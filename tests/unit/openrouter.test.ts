import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { CALL_TIMEOUT_MS } from "../../src/config";
import { chatJson, LlmError } from "../../src/llm/openrouter";
import { createLlmStub, messagesOf, type StubStep } from "../helpers/llmStub";

const Schema = z.object({ ok: z.boolean() });
const GOOD: StubStep = { content: { ok: true }, costUsd: 0.002 };
const KEY = "sk-or-secret-key-123";

function request() {
  return {
    model: "tailor/model",
    system: "You are a test.",
    user: "Say ok.",
    schema: Schema,
    temperature: 0.4,
    maxTokens: 100,
  };
}

function bodyText(init: RequestInit | undefined): string {
  return typeof init?.body === "string" ? init.body : "";
}

async function failureOf(options: Parameters<typeof chatJson>[1]): Promise<LlmError> {
  try {
    await chatJson(request(), options);
  } catch (e) {
    if (e instanceof LlmError) return e;
    throw e;
  }
  throw new Error("expected chatJson to fail");
}

describe("chatJson", () => {
  it("returns the value, the cost and one attempt for a good reply", async () => {
    const stub = createLlmStub([GOOD]);
    const result = await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    expect(result).toEqual({ value: { ok: true }, costUsd: 0.002, attempts: 1 });
  });

  it("sends one request to the OpenRouter url with the key only in the header", async () => {
    const stub = createLlmStub([GOOD]);
    const fetchSpy = vi.fn(stub.fetch);
    await chatJson(request(), { apiKey: KEY, fetchFn: fetchSpy });

    const [url, init] = fetchSpy.mock.calls[0] ?? [];
    expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${KEY}`);
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
    expect(bodyText(init)).not.toContain(KEY);

    const body = z
      .object({
        model: z.string(),
        temperature: z.number(),
        response_format: z.object({
          type: z.literal("json_schema"),
          json_schema: z.object({ strict: z.literal(true), schema: z.looseObject({}) }),
        }),
      })
      .parse(JSON.parse(bodyText(init)));
    expect(body.model).toBe("tailor/model");
    expect(body.temperature).toBe(0.4);
    expect(messagesOf(stub.calls[0])).toEqual({ system: "You are a test.", user: "Say ok." });
  });

  const failures: [string, StubStep][] = [
    ["bad JSON", { rawContent: "not json", costUsd: 0.001 }],
    ["a schema failure", { content: { wrong: 1 }, costUsd: 0.001 }],
    ["a 500", { status: 500 }],
  ];
  for (const [name, failing] of failures) {
    it(`retries ${name} and succeeds on attempt 3`, async () => {
      const stub = createLlmStub([failing, failing, GOOD]);
      const result = await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
      expect(result.attempts).toBe(3);
      expect(result.value).toEqual({ ok: true });
      expect(stub.calls).toHaveLength(3);
    });
  }

  it("retries a timeout and succeeds on attempt 3", async () => {
    const stub = createLlmStub([GOOD]);
    let calls = 0;
    const fetchFn: typeof fetch = (input, init) => {
      calls += 1;
      if (calls < 3) return Promise.reject(new DOMException("timed out", "TimeoutError"));
      return stub.fetch(input, init);
    };
    const result = await chatJson(request(), { apiKey: KEY, fetchFn });
    expect(result.attempts).toBe(3);
  });

  it("retries when reading the body fails", async () => {
    const stub = createLlmStub([GOOD]);
    let calls = 0;
    const fetchFn: typeof fetch = (input, init) => {
      calls += 1;
      if (calls < 3) {
        const body = new ReadableStream<Uint8Array>({
          pull: (controller) => {
            controller.error(new TypeError("connection reset"));
          },
        });
        return Promise.resolve(new Response(body));
      }
      return stub.fetch(input, init);
    };
    const result = await chatJson(request(), { apiKey: KEY, fetchFn });
    expect(result.attempts).toBe(3);

    const alwaysBroken: typeof fetch = () =>
      Promise.resolve(
        new Response(
          new ReadableStream<Uint8Array>({
            pull: (controller) => {
              controller.error(new TypeError(`reset ${KEY}`));
            },
          }),
        ),
      );
    const error = await failureOf({ apiKey: KEY, fetchFn: alwaysBroken });
    expect(error.message).toBe("Could not reach OpenRouter");
    expect(error.attempts).toBe(3);
  });

  it("adds up the cost of failed attempts that were billed", async () => {
    const billed: StubStep = { content: { wrong: 1 }, costUsd: 0.004 };
    const stub = createLlmStub([billed, billed, GOOD]);
    const result = await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    expect(result.costUsd).toBeCloseTo(0.01);
  });

  it("throws LlmError with the summed cost and 3 attempts after three failures", async () => {
    const billed: StubStep = { content: { wrong: 1 }, costUsd: 0.003 };
    const stub = createLlmStub([billed, billed, billed]);
    const error = await failureOf({ apiKey: KEY, fetchFn: stub.fetch });
    expect(error.attempts).toBe(3);
    expect(error.costUsd).toBeCloseTo(0.009);
    expect(stub.calls).toHaveLength(3);
  });

  it("explains a 401, a 402 and a network failure without the key", async () => {
    for (const [status, text] of [
      [401, "OpenRouter rejected the API key"],
      [402, "Your OpenRouter credits ran out"],
    ] as const) {
      const stub = createLlmStub([{ status }, { status }, { status }]);
      const error = await failureOf({ apiKey: KEY, fetchFn: stub.fetch });
      expect(error.message).toBe(text);
    }

    const offline: typeof fetch = () => Promise.reject(new TypeError(`failed with ${KEY}`));
    const error = await failureOf({ apiKey: KEY, fetchFn: offline });
    expect(error.message).toBe("Could not reach OpenRouter");
    expect(error.message).not.toContain(KEY);
  });

  it("names the timeout in its message", async () => {
    const slow: typeof fetch = () => Promise.reject(new DOMException("x", "TimeoutError"));
    const error = await chatJson(request(), { apiKey: KEY, fetchFn: slow }).catch(
      (e: unknown) => e,
    );
    expect(error).toMatchObject({
      message: `OpenRouter did not answer within ${CALL_TIMEOUT_MS / 1000} s`,
    });
  });

  it("treats a reply without a cost as a failure", async () => {
    const noCost: typeof fetch = () =>
      Promise.resolve(
        new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] })),
      );
    await expect(chatJson(request(), { apiKey: KEY, fetchFn: noCost })).rejects.toThrow(
      "unexpected shape",
    );
  });
});
