import { COST_CAP_USD, MAX_ROUNDS, TARGET_SCORE } from "./config";
import { guard } from "./honesty";
import { LlmError, type ChatResult } from "./llm/openrouter";
import type {
  Flag,
  JobPosting,
  Outcome,
  Profile,
  Resume,
  Round,
  ScoreReply,
  TailorReply,
} from "./model";
import type { TailorInput } from "./tailor";

export interface LoopInput {
  job: JobPosting;
  base: Resume;
  profile: Profile;
}

export interface LoopDeps {
  tailor: (input: TailorInput) => Promise<Pick<ChatResult<TailorReply>, "value" | "costUsd">>;
  score: (
    job: JobPosting,
    resume: Resume,
  ) => Promise<Pick<ChatResult<ScoreReply>, "value" | "costUsd">>;
  onProgress: (progress: Progress) => void;
}

export interface Progress {
  round: number;
  step: "tailoring" | "scoring" | "scored";
  costUsd: number;
  score?: number;
  // How long the round took, set when it is scored.
  ms?: number;
}

export interface BestVersion {
  resume: Resume;
  flags: Flag[];
  reverts: string[];
  score: number;
  gaps: string[];
  missing: string[];
  round: number;
}

export interface LoopResult {
  outcome: Outcome;
  best: BestVersion | null;
  rounds: Round[];
  costUsd: number;
  error: string | null;
}

// The caps live here, in code: neither model can ask for another round or more money.
export async function runLoop(input: LoopInput, deps: LoopDeps): Promise<LoopResult> {
  const { job, base, profile } = input;
  const rounds: Round[] = [];
  let spent = 0;
  let best: BestVersion | null = null;
  let lastTailorCost = 0;
  let lastScoreCost = 0;
  let previous: Resume | null = null;
  let suggestions: string[] = [];

  const finish = (outcome: Outcome, error: string | null = null): LoopResult => ({
    outcome,
    best,
    rounds,
    costUsd: spent,
    error,
  });
  // OpenRouter reports a call's cost only afterwards, so the next call's cost is forecast from the last of its kind.
  const wouldPassCap = (forecast: number) => spent + forecast > COST_CAP_USD;

  try {
    for (let round = 1; round <= MAX_ROUNDS; round++) {
      const roundStart = spent;
      const roundStartedAt = Date.now();
      if (wouldPassCap(lastTailorCost)) return finish("cost-limit");

      deps.onProgress({ round, step: "tailoring", costUsd: spent });
      const reply = await deps.tailor({ job, base, profile, previous, suggestions });
      spent += reply.costUsd;
      lastTailorCost = reply.costUsd;
      const guarded = guard(base, reply.value, { job, profile });

      if (wouldPassCap(lastScoreCost)) return finish("cost-limit");

      deps.onProgress({ round, step: "scoring", costUsd: spent });
      const scored = await deps.score(job, guarded.resume);
      spent += scored.costUsd;
      lastScoreCost = scored.costUsd;

      const result = scored.value;
      const ms = Date.now() - roundStartedAt;
      rounds.push({ round, score: result.score, costUsd: spent - roundStart, ms });
      if (!best || result.score > best.score) {
        best = {
          ...guarded,
          score: result.score,
          gaps: result.suggestions,
          missing: result.missing,
          round,
        };
      }
      deps.onProgress({ round, step: "scored", costUsd: spent, score: result.score, ms });
      if (result.score >= TARGET_SCORE) return finish("target-reached");

      previous = guarded.resume;
      suggestions = result.suggestions;
    }
    return finish("best-of-rounds");
  } catch (e) {
    if (!(e instanceof LlmError)) throw e;
    spent += e.costUsd;
    return finish("failed", e.message);
  }
}
