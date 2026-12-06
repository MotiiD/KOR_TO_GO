import { z } from "zod";
import { JobPostingSchema, PageReadSchema } from "./model";

export const ReadJobRequestSchema = z.object({ type: z.literal("read-job") });
export type ReadJobRequest = z.infer<typeof ReadJobRequestSchema>;

// Why a read failed. The first three come from the page; "missing" is the panel's: no script answered.
export const ReadFailureCodeSchema = z.enum(["empty", "too-short", "not-a-job", "missing"]);
export type ReadFailureCode = z.infer<typeof ReadFailureCodeSchema>;

export const ReadJobReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), job: JobPostingSchema, read: PageReadSchema }),
  z.object({
    ok: z.literal(false),
    code: ReadFailureCodeSchema.exclude(["missing"]),
    reason: z.string(),
    read: PageReadSchema,
  }),
]);
export type ReadJobReply = z.infer<typeof ReadJobReplySchema>;

export const StartRunRequestSchema = z.object({
  type: z.literal("start-run"),
  job: JobPostingSchema,
  resumeId: z.string().min(1),
});
export type StartRunRequest = z.infer<typeof StartRunRequestSchema>;

export const StartRunReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), runId: z.string() }),
  z.object({ ok: z.literal(false), error: z.string() }),
]);
export type StartRunReply = z.infer<typeof StartRunReplySchema>;
