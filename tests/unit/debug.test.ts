import { describe, expect, it, vi } from "vitest";
import { callLine, debugReport, traceSink } from "../../src/debug";
import type { CallTrace, DebugEntry, ReadReport } from "../../src/model";
import { makeSettings } from "../helpers/factories";

const CALL: CallTrace = {
  kind: "call",
  at: "2026-12-06T10:00:00Z",
  purpose: "scorer",
  model: "scorer/model",
  attempt: 1,
  ms: 4200,
  status: 200,
  finishReason: "stop",
  promptTokens: 1820,
  completionTokens: 340,
  reasoningTokens: 210,
  costUsd: 0.0041,
  outcome: "ok",
  detail: "",
  reply: '{"score":80}',
};

const READ: ReadReport = {
  kind: "read",
  at: "2026-12-06T10:00:05Z",
  url: "https://www.linkedin.com/jobs/view/1/",
  adapter: "linkedin",
  script: "answered",
  waitedMs: 250,
  probes: [{ name: "#job-details", found: 1, chars: 5120 }],
  outcome: "read",
};

describe("traceSink", () => {
  it("records nothing while debug is off", () => {
    expect(traceSink(makeSettings({ debug: false }), () => Promise.resolve())).toBeUndefined();
  });

  it("hands every trace to the log while debug is on", () => {
    const append = vi.fn(() => Promise.resolve());
    traceSink(makeSettings({ debug: true }), append)?.(CALL);
    expect(append).toHaveBeenCalledWith(CALL);
  });
});

describe("traceSink when the log can't be written", () => {
  it("swallows the failure, so the call being logged is not affected", async () => {
    const append = vi.fn(() => Promise.reject(new Error("storage is full")));
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    traceSink(makeSettings({ debug: true }), append)?.(CALL);
    await new Promise((resolve) => setTimeout(resolve, 20));
    process.off("unhandledRejection", unhandled);
    expect(append).toHaveBeenCalledOnce();
    expect(unhandled).not.toHaveBeenCalled();
  });
});

describe("debugReport", () => {
  it("describes a call with its time, tokens, reasoning and cost", () => {
    expect(callLine(CALL)).toBe(
      "scorer scorer/model attempt 1: 4.2 s, 1820 in / 340 out (210 reasoning), $0.004, ok",
    );
  });

  it("shows unknown token counts as a question mark", () => {
    expect(callLine({ ...CALL, promptTokens: null, completionTokens: null })).toContain(
      "? in / ? out",
    );
  });

  it("lists calls and reads, and shows a reply only for a failed call", () => {
    const failed: CallTrace = {
      ...CALL,
      attempt: 2,
      outcome: "bad-format",
      finishReason: "length",
      detail: "score: Too big",
      reply: "x".repeat(900),
    };
    const entries: DebugEntry[] = [failed, CALL, READ];
    const report = debugReport(entries);
    expect(report).toContain("finish: length; score: Too big");
    expect(report).toContain(`reply: ${"x".repeat(500)}`);
    expect(report).not.toContain("x".repeat(501));
    expect(report).not.toContain('{"score":80}');
    expect(report).toContain("read https://www.linkedin.com/jobs/view/1/ adapter linkedin");
    expect(report).toContain("#job-details x1 5120 chars");
  });
});
