import { z } from "zod";

export interface StubStep {
  content?: unknown;
  costUsd?: number;
  status?: number;
  rawContent?: string;
  finishReason?: string;
  promptTokens?: number;
  completionTokens?: number;
  reasoningTokens?: number;
}

export interface StubCall {
  model: string;
  body: unknown;
}

export interface StubResponse {
  status: number;
  body: unknown;
}

export interface LlmStub {
  calls: StubCall[];
  respond: (requestBody: unknown) => StubResponse;
  fetch: typeof fetch;
}

export function chatCompletion(
  content: string,
  costUsd: number,
  extras: Omit<StubStep, "content" | "costUsd" | "status" | "rawContent"> = {},
): unknown {
  const completion = extras.completionTokens ?? 100;
  const prompt = extras.promptTokens ?? 100;
  return {
    id: "gen-stub",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: extras.finishReason ?? "stop",
      },
    ],
    usage: {
      prompt_tokens: prompt,
      completion_tokens: completion,
      total_tokens: prompt + completion,
      cost: costUsd,
      ...(extras.reasoningTokens === undefined
        ? {}
        : { completion_tokens_details: { reasoning_tokens: extras.reasoningTokens } }),
    },
  };
}

const RequestSchema = z.object({
  messages: z.array(z.object({ role: z.string(), content: z.string() })),
});

// The text the model was sent, so tests can check what went into a prompt.
export function messagesOf(call: StubCall | undefined): { system: string; user: string } {
  const { messages } = RequestSchema.parse(call?.body);
  return {
    system: messages.find((m) => m.role === "system")?.content ?? "",
    user: messages.find((m) => m.role === "user")?.content ?? "",
  };
}

function modelOf(body: unknown): string {
  if (typeof body === "object" && body !== null && "model" in body) {
    return String(body.model);
  }
  return "";
}

// Replies to calls in order, one step per call. A step with a status other than 200 is an HTTP error.
export function createLlmStub(steps: StubStep[]): LlmStub {
  const calls: StubCall[] = [];

  const respond = (requestBody: unknown): StubResponse => {
    calls.push({ model: modelOf(requestBody), body: requestBody });
    const step = steps[calls.length - 1];
    if (!step) return { status: 500, body: { error: { message: "stub script exhausted" } } };
    if (step.status && step.status !== 200) {
      return { status: step.status, body: { error: { message: "stub error" } } };
    }
    const content = step.rawContent ?? JSON.stringify(step.content);
    return { status: 200, body: chatCompletion(content, step.costUsd ?? 0.001, step) };
  };

  const stubFetch: typeof fetch = (_input, init) => {
    const text = typeof init?.body === "string" ? init.body : "null";
    const result = respond(JSON.parse(text));
    return Promise.resolve(
      new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { "Content-Type": "application/json" },
      }),
    );
  };

  return { calls, respond, fetch: stubFetch };
}
