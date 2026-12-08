import type { LoopInput, LoopResult, Progress } from "./loop";
import type { StartRunReply, StartRunRequest } from "./messages";
import {
  isActiveStatus,
  type HistoryRecord,
  type Profile,
  type Resume,
  type Round,
  type Run,
  type Settings,
} from "./model";

export interface RunnerDeps {
  getSettings: () => Promise<Settings>;
  getProfile: () => Promise<Profile>;
  getResumes: () => Promise<Resume[]>;
  getRun: () => Promise<Run | null>;
  saveRun: (run: Run) => Promise<void>;
  saveHistoryRecord: (record: HistoryRecord) => Promise<void>;
  executeLoop: (
    input: LoopInput,
    settings: Settings,
    onProgress: (progress: Progress) => void,
  ) => Promise<LoopResult>;
  keepAlive: () => () => void;
  now: () => Date;
  newId: () => string;
}

export const INTERRUPTED_MESSAGE = "The run was interrupted. Tailor again.";

function refuse(error: string): { reply: StartRunReply; finished: Promise<void> } {
  return { reply: { ok: false, error }, finished: Promise.resolve() };
}

// The background's brain, with its dependencies passed in so tests can run it without Chrome.
export function createRunner(deps: RunnerDeps) {
  // Two start messages can arrive before the first run is saved, so storage alone can't tell.
  let starting = false;

  async function execute(
    request: StartRunRequest,
    resume: Resume,
    settings: Settings,
    profile: Profile,
    first: Run,
  ): Promise<void> {
    const { job } = request;
    let run = first;
    let roundStartCost = 0;
    let saves = Promise.resolve();
    const save = (next: Run) => {
      run = next;
      saves = saves.then(() => deps.saveRun(next));
    };

    const stopKeepAlive = deps.keepAlive();
    try {
      const result = await deps.executeLoop({ job, base: resume, profile }, settings, (p) => {
        if (p.step === "tailoring") {
          roundStartCost = p.costUsd;
          save({ ...run, status: "tailoring", round: p.round, costUsd: p.costUsd });
        } else if (p.step === "scoring") {
          save({ ...run, status: "scoring", round: p.round, costUsd: p.costUsd });
        } else if (p.score !== undefined) {
          const round: Round = {
            round: p.round,
            score: p.score,
            costUsd: p.costUsd - roundStartCost,
            ms: p.ms ?? 0,
          };
          save({ ...run, status: "scoring", costUsd: p.costUsd, rounds: [...run.rounds, round] });
        }
      });
      await saves;

      if (result.best) {
        await deps.saveHistoryRecord({
          url: job.url,
          job,
          date: deps.now().toISOString(),
          baseResume: resume,
          finalResume: result.best.resume,
          score: result.best.score,
          gaps: result.best.gaps,
          missing: result.best.missing,
          costUsd: result.costUsd,
          rounds: result.rounds,
          outcome: result.outcome,
          error: result.error,
          flags: result.best.flags,
          reverts: result.best.reverts,
          status: "tailored",
        });
      }
      await deps.saveRun({
        ...run,
        status: result.outcome,
        round: result.rounds.length || run.round,
        costUsd: result.costUsd,
        rounds: result.rounds,
        error: result.error,
      });
    } catch (e) {
      await saves;
      const error = e instanceof Error ? e.message : "The run stopped unexpectedly";
      await deps.saveRun({ ...run, status: "failed", error });
    } finally {
      stopKeepAlive();
    }
  }

  async function start(
    request: StartRunRequest,
  ): Promise<{ reply: StartRunReply; finished: Promise<void> }> {
    if (starting) return refuse("A run is already active");
    starting = true;
    try {
      const current = await deps.getRun();
      if (current && isActiveStatus(current.status)) return refuse("A run is already active");
      const settings = await deps.getSettings();
      if (settings.apiKey === "") return refuse("Add your OpenRouter API key in Settings");
      const resume = (await deps.getResumes()).find((r) => r.id === request.resumeId);
      if (!resume) return refuse("That resume no longer exists");
      const profile = await deps.getProfile();

      const first: Run = {
        id: deps.newId(),
        jobUrl: request.job.url,
        jobTitle: request.job.title,
        resumeId: resume.id,
        startedAt: deps.now().toISOString(),
        status: "tailoring",
        round: 1,
        costUsd: 0,
        rounds: [],
        error: null,
      };
      await deps.saveRun(first);
      const finished = execute(request, resume, settings, profile, first);
      return { reply: { ok: true, runId: first.id }, finished };
    } catch (e) {
      // Stored data that fails its schema throws on read; the panel must still get an answer.
      return refuse(e instanceof Error ? e.message : "Couldn't start the run");
    } finally {
      starting = false;
    }
  }

  // A run still marked active when the worker starts belongs to a worker that died.
  async function recoverInterruptedRun(): Promise<void> {
    const run = await deps.getRun();
    if (run && isActiveStatus(run.status)) {
      await deps.saveRun({ ...run, status: "failed", error: INTERRUPTED_MESSAGE });
    }
  }

  return { start, recoverInterruptedRun };
}
