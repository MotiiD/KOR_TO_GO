import { z } from "zod";
import { CALL_TIMEOUT_MS, RETRIES } from "../config";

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
}

export interface ChatResult<T> {
  value: T;
  costUsd: number;
  attempts: number;
}

const CompletionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
  usage: z.object({ cost: z.number() }),
});

type Attempt<T> =
  { ok: true; value: T; costUsd: number } | { ok: false; message: string; costUsd: number };

function failure(message: string, costUsd = 0): Attempt<never> {
  return { ok: false, message, costUsd };
}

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

async function attemptOnce<T>(
  req: ChatRequest<T>,
  apiKey: string,
  fetchFn: typeof fetch,
): Promise<Attempt<T>> {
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
    return failure(
      timedOut
        ? `OpenRouter did not answer within ${CALL_TIMEOUT_MS / 1000} s`
        : "Could not reach OpenRouter",
    );
  }

  if (status < 200 || status >= 300) return failure(httpMessage(status, bodyText));

  const completion = CompletionSchema.safeParse(safeJson(bodyText));
  if (!completion.success) return failure("OpenRouter sent a reply in an unexpected shape");
  const costUsd = completion.data.usage.cost;

  const content = completion.data.choices[0]?.message.content ?? "";
  const reply = req.schema.safeParse(safeJson(content));
  if (!reply.success)
    return failure("The model's reply did not match the expected format", costUsd);
  return { ok: true, value: reply.data, costUsd };
}

// The only function that talks to OpenRouter. Every failed call is billed if it got a reply, so its cost is kept.
export async function chatJson<T>(req: ChatRequest<T>, opts: ChatOptions): Promise<ChatResult<T>> {
  const fetchFn = opts.fetchFn ?? fetch;
  const attempts = RETRIES + 1;
  let costUsd = 0;
  let lastMessage = "";
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const result = await attemptOnce(req, opts.apiKey, fetchFn);
    costUsd += result.costUsd;
    if (result.ok) return { value: result.value, costUsd, attempts: attempt };
    lastMessage = result.message;
  }
  throw new LlmError(lastMessage, costUsd, attempts);
}
