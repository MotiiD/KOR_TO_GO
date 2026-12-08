import { describe, expect, it } from "vitest";
import type { LoopResult, Progress } from "../../src/loop";
import type { HistoryRecord, Run } from "../../src/model";
import { createRunner, INTERRUPTED_MESSAGE, type RunnerDeps } from "../../src/runner";
import { makeJob, makeProfile, makeResume, makeRun, makeSettings } from "../helpers/factories";

const job = makeJob();
const request = { type: "start-run", job, resumeId: "resume-backend" } as const;

const PROGRESS: Progress[] = [
  { round: 1, step: "tailoring", costUsd: 0 },
  { round: 1, step: "scoring", costUsd: 0.002 },
  { round: 1, step: "scored", costUsd: 0.004, score: 72, ms: 3000 },
  { round: 2, step: "tailoring", costUsd: 0.004 },
  { round: 2, step: "scoring", costUsd: 0.006 },
  { round: 2, step: "scored", costUsd: 0.008, score: 85, ms: 4000 },
];

function loopResult(overrides: Partial<LoopResult> = {}): LoopResult {
  return {
    outcome: "target-reached",
    best: {
      resume: makeResume({ headline: "Backend Developer" }),
      flags: [{ id: "f1", skill: "PostgreSQL", closeTo: "MySQL", status: "pending" }],
      reverts: ["a revert"],
      score: 85,
      gaps: ["a gap"],
      missing: ["a missing requirement"],
      round: 2,
    },
    rounds: [
      { round: 1, score: 72, costUsd: 0.004, ms: 3000 },
      { round: 2, score: 85, costUsd: 0.004, ms: 4000 },
    ],
    costUsd: 0.008,
    error: null,
    ...overrides,
  };
}

function setup(
  options: {
    settings?: Partial<ReturnType<typeof makeSettings>>;
    run?: Run | null;
    result?: LoopResult;
    throws?: Error;
    progress?: Progress[];
  } = {},
) {
  const saved: Run[] = [];
  const history: HistoryRecord[] = [];
  const loopInputs: unknown[] = [];
  const state = {
    run: options.run ?? null,
    saved,
    history,
    keepAlive: { started: 0, stopped: 0 },
    loopInputs,
  };
  const deps: RunnerDeps = {
    getSettings: () => Promise.resolve(makeSettings(options.settings)),
    getProfile: () => Promise.resolve(makeProfile()),
    getResumes: () => Promise.resolve([makeResume()]),
    getRun: () => Promise.resolve(state.run),
    saveRun: (run) => {
      state.run = run;
      state.saved.push(run);
      return Promise.resolve();
    },
    saveHistoryRecord: (record) => {
      state.history.push(record);
      return Promise.resolve();
    },
    executeLoop: (input, _settings, onProgress) => {
      state.loopInputs.push(input);
      if (options.throws) return Promise.reject(options.throws);
      for (const p of options.progress ?? PROGRESS) onProgress(p);
      return Promise.resolve(options.result ?? loopResult());
    },
    keepAlive: () => {
      state.keepAlive.started += 1;
      return () => {
        state.keepAlive.stopped += 1;
      };
    },
    now: () => new Date("2026-12-02T10:00:00Z"),
    newId: () => "run-new",
  };
  return { runner: createRunner(deps), state, deps };
}

describe("runner.start", () => {
  it("refuses without an API key", async () => {
    const { runner, state } = setup({ settings: { apiKey: "" } });
    const { reply } = await runner.start(request);
    expect(reply).toEqual({ ok: false, error: "Add your OpenRouter API key in Settings" });
    expect(state.saved).toEqual([]);
  });

  it("refuses a resume that does not exist", async () => {
    const { runner } = setup();
    const { reply } = await runner.start({ ...request, resumeId: "gone" });
    expect(reply).toEqual({ ok: false, error: "That resume no longer exists" });
  });

  it("refuses a second run while one is active", async () => {
    for (const status of ["tailoring", "scoring"] as const) {
      const { runner, state } = setup({ run: makeRun({ status }) });
      const { reply } = await runner.start(request);
      expect(reply).toEqual({ ok: false, error: "A run is already active" });
      expect(state.loopInputs).toEqual([]);
    }
  });

  it("refuses a second start that arrives before the first run is saved", async () => {
    const { runner } = setup();
    const [first, second] = await Promise.all([runner.start(request), runner.start(request)]);
    expect(first.reply.ok).toBe(true);
    expect(second.reply).toEqual({ ok: false, error: "A run is already active" });
    await first.finished;
  });

  it("answers with the error when reading stored data throws", async () => {
    const { deps } = setup();
    const broken = createRunner({
      ...deps,
      getSettings: () => Promise.reject(new Error('Stored "settings" is malformed')),
    });
    const { reply } = await broken.start(request);
    expect(reply).toEqual({ ok: false, error: 'Stored "settings" is malformed' });
  });

  it("allows a new run after a finished one", async () => {
    const { runner } = setup({ run: makeRun({ status: "target-reached" }) });
    const { reply, finished } = await runner.start(request);
    expect(reply).toEqual({ ok: true, runId: "run-new" });
    await finished;
  });

  it("writes the run on each step, then the history record, then the final run", async () => {
    const { runner, state } = setup();
    const { reply, finished } = await runner.start(request);
    expect(reply).toEqual({ ok: true, runId: "run-new" });
    await finished;

    expect(state.saved.map((r) => `${r.status}:${r.round}:${r.rounds.length}`)).toEqual([
      "tailoring:1:0",
      "tailoring:1:0",
      "scoring:1:0",
      "scoring:1:1",
      "tailoring:2:1",
      "scoring:2:1",
      "scoring:2:2",
      "target-reached:2:2",
    ]);
    expect(state.run).toMatchObject({ status: "target-reached", costUsd: 0.008, error: null });
    expect(state.saved[3]?.rounds[0]).toMatchObject({ round: 1, score: 72, ms: 3000 });
    expect(state.saved[3]?.rounds[0]?.costUsd).toBeCloseTo(0.004);

    expect(state.history).toHaveLength(1);
    expect(state.history[0]).toMatchObject({
      url: job.url,
      score: 85,
      outcome: "target-reached",
      status: "tailored",
      date: "2026-12-02T10:00:00.000Z",
      gaps: ["a gap"],
      reverts: ["a revert"],
    });
    expect(state.history[0]?.flags).toHaveLength(1);
    expect(state.history[0]?.baseResume.id).toBe("resume-backend");
    expect(state.keepAlive).toEqual({ started: 1, stopped: 1 });
  });

  it("writes no history record when round 1 failed", async () => {
    const result = loopResult({
      outcome: "failed",
      best: null,
      rounds: [],
      error: "OpenRouter rejected the API key",
    });
    const { runner, state } = setup({ result, progress: PROGRESS.slice(0, 1) });
    await (
      await runner.start(request)
    ).finished;
    expect(state.history).toEqual([]);
    expect(state.run).toMatchObject({
      status: "failed",
      error: "OpenRouter rejected the API key",
    });
  });

  it("writes a history record with outcome failed when a version exists", async () => {
    const { runner, state } = setup({
      result: loopResult({
        outcome: "failed",
        error: "The model's reply did not match the expected format",
      }),
    });
    await (
      await runner.start(request)
    ).finished;
    expect(state.history[0]).toMatchObject({
      outcome: "failed",
      error: "The model's reply did not match the expected format",
    });
    expect(state.run?.status).toBe("failed");
  });

  it("marks the run failed and stops the keep-alive when the loop throws", async () => {
    const { runner, state } = setup({ throws: new Error("boom"), progress: [] });
    await (
      await runner.start(request)
    ).finished;
    expect(state.run).toMatchObject({ status: "failed", error: "boom" });
    expect(state.keepAlive).toEqual({ started: 1, stopped: 1 });
  });
});

describe("runner.recoverInterruptedRun", () => {
  it("turns tailoring and scoring into failed with the message", async () => {
    for (const status of ["tailoring", "scoring"] as const) {
      const { runner, state } = setup({ run: makeRun({ status, round: 2 }) });
      await runner.recoverInterruptedRun();
      expect(state.run).toMatchObject({ status: "failed", round: 2, error: INTERRUPTED_MESSAGE });
    }
  });

  it("leaves finished runs and an empty record alone", async () => {
    for (const run of [
      makeRun({ status: "target-reached" }),
      makeRun({ status: "failed", error: "x" }),
      null,
    ]) {
      const { runner, state } = setup({ run });
      await runner.recoverInterruptedRun();
      expect(state.saved).toEqual([]);
    }
  });
});
