import { describe, expect, it } from "vitest";
import { COST_CAP_USD } from "../../src/config";
import { LlmError } from "../../src/llm/openrouter";
import { runLoop, type LoopDeps, type Progress } from "../../src/loop";
import type { TailorInput } from "../../src/tailor";
import {
  makeJob,
  makeProfile,
  makeResume,
  makeScoreReply,
  makeTailorReply,
} from "../helpers/factories";

const input = { job: makeJob(), base: makeResume(), profile: makeProfile() };

interface Script {
  scores: (number | LlmError)[];
  tailorCost?: number;
  scoreCost?: number;
  tailorFailsOnCall?: number;
}

function scripted(script: Script) {
  const calls = { tailor: 0, score: 0 };
  const progress: Progress[] = [];
  const tailorInputs: TailorInput[] = [];
  const deps: LoopDeps = {
    tailor: (tailorInput) => {
      calls.tailor += 1;
      tailorInputs.push(tailorInput);
      if (script.tailorFailsOnCall === calls.tailor) {
        return Promise.reject(new LlmError("tailor broke", 0.01, 3));
      }
      return Promise.resolve({
        value: makeTailorReply(input.base),
        costUsd: script.tailorCost ?? 0.001,
      });
    },
    score: () => {
      const next = script.scores[calls.score];
      calls.score += 1;
      if (next === undefined) throw new Error("script ran out of scores");
      if (next instanceof LlmError) return Promise.reject(next);
      return Promise.resolve({
        value: makeScoreReply(next, [`suggestion after ${next}`], [`missing after ${next}`]),
        costUsd: script.scoreCost ?? 0.001,
      });
    },
    onProgress: (p) => progress.push(p),
  };
  return { deps, calls, progress, tailorInputs };
}

describe("runLoop", () => {
  it("stops at the first round that scores 80 or more", async () => {
    const run = scripted({ scores: [72, 85, 90] });
    const result = await runLoop(input, run.deps);
    expect(result.outcome).toBe("target-reached");
    expect(result.rounds.map((r) => r.score)).toEqual([72, 85]);
    expect(run.calls.tailor + run.calls.score).toBe(4);
    expect(result.best).toMatchObject({
      score: 85,
      round: 2,
      gaps: ["suggestion after 85"],
      missing: ["missing after 85"],
    });
  });

  it("times each round and reports it with the score", async () => {
    const run = scripted({ scores: [72, 85] });
    const result = await runLoop(input, run.deps);
    expect(result.rounds.every((r) => r.ms >= 0)).toBe(true);
    const scored = run.progress.filter((p) => p.step === "scored");
    expect(scored.map((p) => p.ms)).toEqual(result.rounds.map((r) => r.ms));
  });

  it("stops after 5 rounds of 70 and keeps the best", async () => {
    const run = scripted({ scores: [70, 70, 70, 70, 70] });
    const result = await runLoop(input, run.deps);
    expect(result.outcome).toBe("best-of-rounds");
    expect(result.rounds).toHaveLength(5);
    expect(run.calls.tailor + run.calls.score).toBe(10);
    expect(result.best?.round).toBe(1);
  });

  it("keeps the highest score, and the earlier round on a tie", async () => {
    const run = scripted({ scores: [60, 75, 75, 65, 70] });
    const result = await runLoop(input, run.deps);
    expect(result.best).toMatchObject({ score: 75, round: 2 });
  });

  it("stops at the cost limit with a total of at most $0.10", async () => {
    const run = scripted({ scores: [50, 50, 50, 50, 50], tailorCost: 0.03, scoreCost: 0.03 });
    const result = await runLoop(input, run.deps);
    expect(result.outcome).toBe("cost-limit");
    expect(result.costUsd).toBeLessThanOrEqual(COST_CAP_USD);
    expect(result.best?.score).toBe(50);
  });

  it("never passes the cap, whatever the call costs", async () => {
    for (const [tailorCost, scoreCost] of [
      [0.01, 0.02],
      [0.04, 0.01],
      [0.025, 0.015],
      [0.05, 0.05],
    ]) {
      const run = scripted({ scores: Array.from({ length: 5 }, () => 40), tailorCost, scoreCost });
      const result = await runLoop(input, run.deps);
      expect(result.costUsd).toBeLessThanOrEqual(COST_CAP_USD + 1e-9);
    }
  });

  it("stops before a call whose forecast would cross the cap", async () => {
    const run = scripted({ scores: [50, 50], tailorCost: 0.05, scoreCost: 0.02 });
    const result = await runLoop(input, run.deps);
    expect(result.outcome).toBe("cost-limit");
    expect(run.calls).toEqual({ tailor: 1, score: 1 });
    expect(result.costUsd).toBeCloseTo(0.07);
  });

  it("stops before scoring when the tailor call used up the budget", async () => {
    const run = scripted({ scores: [50], tailorCost: 0.2 });
    const result = await runLoop(input, run.deps);
    expect(result.outcome).toBe("cost-limit");
    expect(result.best).toBeNull();
    expect(run.calls.score).toBe(0);
  });

  it("returns failed with round 2's best when round 3 fails, counting the cost of the failure", async () => {
    const run = scripted({ scores: [70, 75, 80], tailorFailsOnCall: 3 });
    const result = await runLoop(input, run.deps);
    expect(result.outcome).toBe("failed");
    expect(result.error).toBe("tailor broke");
    expect(result.best).toMatchObject({ score: 75, round: 2 });
    expect(result.costUsd).toBeCloseTo(0.004 + 0.01);
  });

  it("returns failed with no best when round 1 fails", async () => {
    const run = scripted({ scores: [new LlmError("scorer broke", 0.02, 3)] });
    const result = await runLoop(input, run.deps);
    expect(result.outcome).toBe("failed");
    expect(result.best).toBeNull();
    expect(result.error).toBe("scorer broke");
    expect(result.costUsd).toBeCloseTo(0.001 + 0.02);
  });

  it("lets unexpected errors through", async () => {
    const run = scripted({ scores: [] });
    await expect(runLoop(input, run.deps)).rejects.toThrow("script ran out of scores");
  });

  it("reports tailoring, scoring and scored for each round in order", async () => {
    const run = scripted({ scores: [70, 85] });
    await runLoop(input, run.deps);
    expect(run.progress.map((p) => `${p.round}:${p.step}`)).toEqual([
      "1:tailoring",
      "1:scoring",
      "1:scored",
      "2:tailoring",
      "2:scoring",
      "2:scored",
    ]);
    expect(run.progress[2]?.score).toBe(70);
    expect(run.progress[5]?.score).toBe(85);
  });

  it("gives the next round the last guarded version and its suggestions", async () => {
    const run = scripted({ scores: [70, 85] });
    await runLoop(input, run.deps);
    expect(run.tailorInputs[0]).toMatchObject({ previous: null, suggestions: [] });
    expect(run.tailorInputs[1]?.previous?.id).toBe(input.base.id);
    expect(run.tailorInputs[1]?.suggestions).toEqual(["suggestion after 70"]);
    expect(JSON.stringify(run.tailorInputs)).not.toContain("missing after");
  });

  it("scores the guarded resume, not the raw reply", async () => {
    const scored: string[] = [];
    const run = scripted({ scores: [90] });
    const deps: LoopDeps = {
      ...run.deps,
      tailor: () =>
        Promise.resolve({
          value: makeTailorReply(input.base, { summary: "Saved $7M a year." }),
          costUsd: 0.001,
        }),
      score: (job, resume) => {
        scored.push(resume.summary);
        return run.deps.score(job, resume);
      },
    };
    const result = await runLoop(input, deps);
    expect(scored).toEqual([input.base.summary]);
    expect(result.best?.reverts.length).toBeGreaterThan(0);
  });
});
