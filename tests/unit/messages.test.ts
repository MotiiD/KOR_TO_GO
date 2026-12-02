import { describe, expect, it } from "vitest";
import {
  ReadJobReplySchema,
  ReadJobRequestSchema,
  StartRunReplySchema,
  StartRunRequestSchema,
} from "../../src/messages";
import { makeJob } from "../helpers/factories";

describe("messages", () => {
  it("parses valid requests and replies", () => {
    expect(ReadJobRequestSchema.safeParse({ type: "read-job" }).success).toBe(true);
    expect(
      StartRunRequestSchema.safeParse({ type: "start-run", job: makeJob(), resumeId: "r1" })
        .success,
    ).toBe(true);
    expect(ReadJobReplySchema.safeParse({ ok: true, job: makeJob() }).success).toBe(true);
    expect(ReadJobReplySchema.safeParse({ ok: false, reason: "No." }).success).toBe(true);
    expect(StartRunReplySchema.safeParse({ ok: true, runId: "x" }).success).toBe(true);
    expect(StartRunReplySchema.safeParse({ ok: false, error: "Busy" }).success).toBe(true);
  });

  it("rejects unknown types and malformed messages", () => {
    expect(ReadJobRequestSchema.safeParse({ type: "other" }).success).toBe(false);
    expect(ReadJobRequestSchema.safeParse("read-job").success).toBe(false);
    expect(StartRunRequestSchema.safeParse({ type: "start-run", resumeId: "r1" }).success).toBe(
      false,
    );
    expect(
      StartRunRequestSchema.safeParse({ type: "start-run", job: makeJob(), resumeId: "" }).success,
    ).toBe(false);
    expect(ReadJobReplySchema.safeParse({ ok: true }).success).toBe(false);
  });
});
