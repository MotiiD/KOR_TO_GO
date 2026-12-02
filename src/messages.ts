import { z } from "zod";
import { JobPostingSchema } from "./model";

export const ReadJobRequestSchema = z.object({ type: z.literal("read-job") });
export type ReadJobRequest = z.infer<typeof ReadJobRequestSchema>;

export const ReadJobReplySchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), job: JobPostingSchema }),
  z.object({ ok: z.literal(false), reason: z.string() }),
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
