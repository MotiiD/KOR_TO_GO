import { z } from "zod";
import { CALL_TIMEOUT_MS, DEBUG_REPLY_CHARS, REASONING_EFFORT, RETRIES } from "../config";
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

const ErrorBodySchema = z.object({ error: z.object({ message: z.string() }) });

function isNoEndpoints(status: number, bodyText: string): boolean {
  const parsed = ErrorBodySchema.safeParse(safeJson(bodyText));
  return status === 404 && parsed.success && /no endpoints/i.test(parsed.data.error.message);
}

function httpMessage(status: number, bodyText: string): string {
  if (status === 401) return "OpenRouter rejected the API key";
  if (status === 402) return "Your OpenRouter credits ran out";
  if (isNoEndpoints(status, bodyText)) {
    return "No provider for this model supports structured output. Pick another model.";
  }
  const parsed = ErrorBodySchema.safeParse(safeJson(bodyText));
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

// The end of the balanced {...} that starts at `start`, or -1.
function balancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return i;
  }
  return -1;
}

// A code fence or a sentence around the JSON is not a wrong answer, so try each {...} in the text until one parses.
function parseReplyJson(content: string): unknown {
  const whole = safeJson(content.trim());
  if (whole !== null) return whole;
  for (let start = content.indexOf("{"); start !== -1; start = content.indexOf("{", start + 1)) {
    const end = balancedEnd(content, start);
    const parsed = end === -1 ? null : safeJson(content.slice(start, end + 1));
    if (parsed !== null) return parsed;
  }
  return null;
}

const JsonObjectSchema = z.record(z.string(), z.unknown());

// Strict structured output needs every object closed. Zod leaves objects open on the input side.
function closeObjects(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(closeObjects);
  const object = JsonObjectSchema.safeParse(node);
  if (!object.success) return node;
  const entries = Object.entries(object.data).map(([key, value]): [string, unknown] => [
    key,
    closeObjects(value),
  ]);
  const closed = Object.fromEntries(entries);
  return "properties" in closed ? { ...closed, additionalProperties: false } : closed;
}

type OptionalParameter = "reasoning" | "temperature";

// With require_parameters, OpenRouter finds no endpoint for a model that rejects any parameter we send:
// gpt-4.1-mini has no reasoning, claude-haiku-5.5 takes no temperature. A 404 is not billed, so the call
// is sent again with fewer parameters until a model accepts it.
const PARAMETER_FALLBACKS: readonly (readonly OptionalParameter[])[] = [
  [],
  ["reasoning"],
  ["temperature"],
  ["reasoning", "temperature"],
];

// The variant each model last accepted, so the next call starts there and skips the 404s. A restart of the worker forgets it.
const acceptedVariant = new Map<string, number>();

export function forgetAcceptedParameters(): void {
  acceptedVariant.clear();
}

function requestBody<T>(
  req: ChatRequest<T>,
  user: string,
  omit: readonly OptionalParameter[],
): string {
  // The input side, because the reply schemas normalize what the model sends (a transform has no JSON schema).
  const jsonSchema = Object.fromEntries(
    Object.entries(z.toJSONSchema(req.schema, { io: "input" })).filter(
      ([key]) => key !== "$schema",
    ),
  );
  return JSON.stringify({
    model: req.model,
    messages: [
      { role: "system", content: req.system },
      { role: "user", content: user },
    ],
    temperature: omit.includes("temperature") ? undefined : req.temperature,
    max_tokens: req.maxTokens,
    response_format: {
      type: "json_schema",
      json_schema: { name: "reply", strict: true, schema: closeObjects(jsonSchema) },
    },
    usage: { include: true },
    // Only providers that really support json_schema, or the schema may be ignored.
    provider: { require_parameters: true },
    reasoning: omit.includes("reasoning") ? undefined : { effort: REASONING_EFFORT },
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
  user: string,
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

  let status = 0;
  let bodyText = "";
  try {
    const first = acceptedVariant.get(req.model) ?? 0;
    for (const [variant, omit] of PARAMETER_FALLBACKS.entries()) {
      if (variant < first) continue;
      const response = await fetchFn(`${BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "X-Title": "Resume Tailor",
        },
        body: requestBody(req, user, omit),
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      });
      status = response.status;
      // The timeout also covers reading the body, so that read belongs inside the same try.
      bodyText = await response.text();
      if (!isNoEndpoints(status, bodyText)) {
        if (status >= 200 && status < 300) acceptedVariant.set(req.model, variant);
        break;
      }
    }
    // A remembered variant that stopped working, such as a provider change, is probed from the start again.
    if (isNoEndpoints(status, bodyText)) acceptedVariant.delete(req.model);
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

  const json = parseReplyJson(content);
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

// At temperature 0 an identical request fails identically, so a retry says why the last reply was rejected.
function retryFeedback(trace: TraceFields): string {
  switch (trace.outcome) {
    case "bad-json":
    case "bad-format":
      return `\n\n# Your last reply was rejected\n${trace.detail}\nReply with JSON that matches the schema.`;
    case "truncated":
      return "\n\n# Your last reply was cut off before it finished\nKeep the reply shorter.";
    default:
      return "";
  }
}

// The only function that talks to OpenRouter. Every failed call is billed if it got a reply, so its cost is kept.
export async function chatJson<T>(req: ChatRequest<T>, opts: ChatOptions): Promise<ChatResult<T>> {
  const fetchFn = opts.fetchFn ?? fetch;
  const attempts = RETRIES + 1;
  let costUsd = 0;
  let lastMessage = "";
  let user = req.user;
  let feedback = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const at = new Date().toISOString();
    const result = await attemptOnce(req, user, opts.apiKey, fetchFn);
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
    // Kept through a timeout or an HTTP error in between: the rejection is still why the request must change.
    feedback = retryFeedback(result.trace) || feedback;
    user = `${req.user}${feedback}`;
  }
  throw new LlmError(lastMessage, costUsd, attempts);
}

export interface ModelInfo {
  id: string;
  // US dollars per one million tokens.
  promptPerMillion: number;
  completionPerMillion: number;
}

const ModelListSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      pricing: z.object({ prompt: z.string(), completion: z.string() }),
      supported_parameters: z.array(z.string()).nullish(),
    }),
  ),
});

// Both calls need structured output, so only models that support it are offered. The list needs no key.
export async function listModels(fetchFn: typeof fetch = fetch): Promise<ModelInfo[]> {
  const failure = new Error("Could not load the model list");
  let body: unknown;
  try {
    const response = await fetchFn(`${BASE_URL}/models`, {
      signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    if (!response.ok) throw failure;
    body = await response.json();
  } catch {
    throw failure;
  }
  const parsed = ModelListSchema.safeParse(body);
  if (!parsed.success) throw failure;
  return (
    parsed.data.data
      .filter((model) => model.supported_parameters?.includes("structured_outputs"))
      .map((model) => ({
        id: model.id,
        promptPerMillion: Number(model.pricing.prompt) * 1_000_000,
        completionPerMillion: Number(model.pricing.completion) * 1_000_000,
      }))
      // Routers such as openrouter/auto have no fixed price (-1), so they can't be priced here.
      .filter((model) => model.promptPerMillion >= 0 && model.completionPerMillion >= 0)
      .sort((a, b) => a.id.localeCompare(b.id))
  );
}
