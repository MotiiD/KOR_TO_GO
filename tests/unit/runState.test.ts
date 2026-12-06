import { describe, expect, it } from "vitest";
import { displayState, outcomeDisplay } from "../../src/runState";
import { makeHistoryRecord, makeRun } from "../helpers/factories";

const pending = { id: "f1", skill: "PostgreSQL", closeTo: "MySQL", status: "pending" } as const;

describe("displayState", () => {
  it("shows the tailoring and scoring steps in the action color", () => {
    expect(displayState(makeRun({ status: "tailoring", round: 3 }), undefined)).toEqual({
      label: "Round 3 of 5: tailoring",
      tone: "action",
    });
    expect(displayState(makeRun({ status: "scoring", round: 3 }), undefined)).toEqual({
      label: "Round 3 of 5: scoring",
      tone: "action",
    });
  });

  it("shows the score once the round is scored", () => {
    const run = makeRun({
      status: "scoring",
      round: 3,
      rounds: [{ round: 3, score: 74, costUsd: 0.01, ms: 2000 }],
    });
    expect(displayState(run, undefined)).toEqual({ label: "Round 3 of 5: 74/100", tone: "action" });
  });

  it("shows the outcome of a finished run that left no version", () => {
    expect(displayState(makeRun({ status: "target-reached" }), undefined)).toEqual({
      label: "Target reached",
      tone: "pass",
    });
    expect(displayState(makeRun({ status: "best-of-rounds" }), undefined)).toEqual({
      label: "Best of 5 rounds",
      tone: "close",
    });
    expect(displayState(makeRun({ status: "cost-limit" }), undefined)).toEqual({
      label: "Cost limit reached",
      tone: "close",
    });
    expect(displayState(makeRun({ status: "failed" }), undefined)).toEqual({
      label: "Failed",
      tone: "low",
    });
  });

  it("asks for approval with the right plural while flags are pending", () => {
    const one = makeHistoryRecord({ flags: [pending] });
    expect(displayState(makeRun({ status: "target-reached" }), one)).toEqual({
      label: "1 skill needs your approval",
      tone: "close",
    });
    const two = makeHistoryRecord({ flags: [pending, { ...pending, id: "f2", skill: "Go" }] });
    expect(displayState(null, two)).toEqual({
      label: "2 skills need your approval",
      tone: "close",
    });
  });

  it("says File ready when no flag is pending", () => {
    expect(displayState(null, makeHistoryRecord())).toEqual({ label: "File ready", tone: "pass" });
    const done = makeHistoryRecord({ flags: [{ ...pending, status: "approved" }] });
    expect(displayState(makeRun({ status: "best-of-rounds" }), done)?.label).toBe("File ready");
  });

  it("has nothing to show without a run or a record", () => {
    expect(displayState(null, undefined)).toBeNull();
  });
});

describe("outcomeDisplay", () => {
  it("keeps the outcome label of a run that ended with a version", () => {
    expect(outcomeDisplay("target-reached").label).toBe("Target reached");
    expect(outcomeDisplay("failed").tone).toBe("low");
  });
});
