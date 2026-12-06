import { z } from "zod";
import { CALL_TIMEOUT_MS, DEBUG_REPLY_CHARS, RETRIES } from "../config";
import type { CallPurpose, CallTrace } from "../model";

const BASE_URL = "https://openrouter.ai/api/v1";

export class LlmError extends Error {
  constructor(
    message: string,
    readonly costUsd: number,
    readonly attempts: number,
  ) {
    super(message);
    this.name = "LlmError";
  }
}

export interface ChatRequest<T> {
  purpose: CallPurpose;
  model: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  temperature: number;
  maxTokens: number;
}

export interface ChatOptions {
  apiKey: string;
  fetchFn?: typeof fetch;
  // Called once per attempt, for the debug log. The trace never holds the key or the request.
  onCall?: (trace: CallTrace) => void;
}

export interface ChatResult<T> {
  value: T;
  costUsd: number;
  attempts: number;
}

const CompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string() }),
        finish_reason: z.string().nullish(),
      }),
    )
    .min(1),
  usage: z.object({
    cost: z.number(),
    prompt_tokens: z.number().nullish(),
    completion_tokens: z.number().nullish(),
    completion_tokens_details: z.object({ reasoning_tokens: z.number().nullish() }).nullish(),
  }),
});

type TraceFields = Pick<
  CallTrace,
  | "ms"
  | "status"
  | "finishReason"
  | "promptTokens"
  | "completionTokens"
  | "reasoningTokens"
  | "outcome"
  | "detail"
  | "reply"
>;

type Attempt<T> =
  | { ok: true; value: T; costUsd: number; trace: TraceFields }
  | { ok: false; message: string; costUsd: number; trace: TraceFields };

function httpMessage(status: number, bodyText: string): string {
  if (status === 401) return "OpenRouter rejected the API key";
  if (status === 402) return "Your OpenRouter credits ran out";
  const parsed = z
    .object({ error: z.object({ message: z.string() }) })
    .safeParse(safeJson(bodyText));
  const detail = parsed.success ? `: ${parsed.data.error.message.slice(0, 200)}` : "";
  return `OpenRouter returned HTTP ${status}${detail}`;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function requestBody<T>(req: ChatRequest<T>): string {
  const jsonSchema = Object.fromEntries(
    Object.entries(z.toJSONSchema(req.schema)).filter(([key]) => key !== "$schema"),
  );
  return JSON.stringify({
    model: req.model,
    messages: [
      { role: "system", content: req.system },
      { role: "user", content: req.user },
    ],
    temperature: req.temperature,
    max_tokens: req.maxTokens,
    response_format: {
      type: "json_schema",
      json_schema: { name: "reply", strict: true, schema: jsonSchema },
    },
    usage: { include: true },
  });
}

function issueSummary(error: z.ZodError): string {
  return error.issues
    .slice(0, 3)
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}

const NO_USAGE = {
  status: null,
  finishReason: null,
  promptTokens: null,
  completionTokens: null,
  reasoningTokens: null,
  reply: "",
};

async function attemptOnce<T>(
  req: ChatRequest<T>,
  apiKey: string,
  fetchFn: typeof fetch,
): Promise<Attempt<T>> {
  const startedAt = performance.now();
  const elapsed = () => Math.round(performance.now() - startedAt);
  const failed = (
    message: string,
    outcome: TraceFields["outcome"],
    fields: Partial<TraceFields> = {},
    costUsd = 0,
  ): Attempt<never> => ({
    ok: false,
    message,
    costUsd,
    trace: { ...NO_USAGE, ms: elapsed(), outcome, detail: message, ...fields },
  });

  let status: number;
  let bodyText: string;
  try {
    const response = await fetchFn(`${BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "Resume Tailor",
      },
      body: requestBody(req),
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    status = response.status;
    // The timeout also covers reading the body, so that read belongs inside the same try.
    bodyText = await response.text();
  } catch (e) {
    const timedOut = e instanceof DOMException && e.name === "TimeoutError";
    return timedOut
      ? failed(`OpenRouter did not answer within ${CALL_TIMEOUT_MS / 1000} s`, "timeout")
      : failed("Could not reach OpenRouter", "network");
  }

  if (status < 200 || status >= 300) {
    return failed(httpMessage(status, bodyText), "http-error", { status });
  }

  const completion = CompletionSchema.safeParse(safeJson(bodyText));
  if (!completion.success) {
    return failed("OpenRouter sent a reply in an unexpected shape", "bad-format", { status });
  }
  const { usage, choices } = completion.data;
  const content = choices[0]?.message.content ?? "";
  const finishReason = choices[0]?.finish_reason ?? null;
  const known: Partial<TraceFields> = {
    status,
    finishReason,
    promptTokens: usage.prompt_tokens ?? null,
    completionTokens: usage.completion_tokens ?? null,
    reasoningTokens: usage.completion_tokens_details?.reasoning_tokens ?? null,
    reply: content.slice(0, DEBUG_REPLY_CHARS),
  };

  const json = safeJson(content);
  const reply = req.schema.safeParse(json);
  if (reply.success) {
    return {
      ok: true,
      value: reply.data,
      costUsd: usage.cost,
      // A good reply is the rewritten resume, so only failed replies are kept for the log.
      trace: { ...NO_USAGE, ms: elapsed(), outcome: "ok", detail: "", ...known, reply: "" },
    };
  }
  if (finishReason === "length") {
    return failed(
      `The model ran out of tokens before it finished (limit ${req.maxTokens})`,
      "truncated",
      known,
      usage.cost,
    );
  }
  const detail = json === null ? "The reply is not JSON" : issueSummary(reply.error);
  return failed(
    "The model's reply did not match the expected format",
    json === null ? "bad-json" : "bad-format",
    { ...known, detail },
    usage.cost,
  );
}

// The only function that talks to OpenRouter. Every failed call is billed if it got a reply, so its cost is kept.
export async function chatJson<T>(req: ChatRequest<T>, opts: ChatOptions): Promise<ChatResult<T>> {
  const fetchFn = opts.fetchFn ?? fetch;
  const attempts = RETRIES + 1;
  let costUsd = 0;
  let lastMessage = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const at = new Date().toISOString();
    const result = await attemptOnce(req, opts.apiKey, fetchFn);
    costUsd += result.costUsd;
    opts.onCall?.({
      kind: "call",
      at,
      purpose: req.purpose,
      model: req.model,
      attempt,
      costUsd: result.costUsd,
      ...result.trace,
    });
    if (result.ok) return { value: result.value, costUsd, attempts: attempt };
    lastMessage = result.message;
  }
  throw new LlmError(lastMessage, costUsd, attempts);
}
