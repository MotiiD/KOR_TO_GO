import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { CALL_TIMEOUT_MS, DEBUG_REPLY_CHARS, REASONING_EFFORT } from "../../src/config";
import { chatJson, forgetAcceptedParameters, listModels, LlmError } from "../../src/llm/openrouter";
import { ScoreReplySchema, TailorReplySchema, type CallTrace } from "../../src/model";
import { createLlmStub, messagesOf, type StubCall, type StubStep } from "../helpers/llmStub";

const Schema = z.object({ ok: z.boolean() });
const GOOD: StubStep = { content: { ok: true }, costUsd: 0.002 };
const KEY = "sk-or-secret-key-123";

function request() {
  return {
    purpose: "tailor" as const,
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

beforeEach(forgetAcceptedParameters);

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

describe("chatJson traces", () => {
  async function traces(steps: StubStep[], fetchFn?: typeof fetch): Promise<CallTrace[]> {
    const stub = createLlmStub(steps);
    const seen: CallTrace[] = [];
    await chatJson(request(), {
      apiKey: KEY,
      fetchFn: fetchFn ?? stub.fetch,
      onCall: (trace) => seen.push(trace),
    }).catch(() => undefined);
    return seen;
  }

  it("reports one trace per attempt, with timing, tokens, reasoning and cost", async () => {
    const [trace, ...rest] = await traces([
      { ...GOOD, promptTokens: 1500, completionTokens: 300, reasoningTokens: 120 },
    ]);
    expect(rest).toEqual([]);
    expect(trace).toMatchObject({
      kind: "call",
      purpose: "tailor",
      model: "tailor/model",
      attempt: 1,
      status: 200,
      finishReason: "stop",
      promptTokens: 1500,
      completionTokens: 300,
      reasoningTokens: 120,
      costUsd: 0.002,
      outcome: "ok",
      reply: "",
    });
    expect(trace?.ms).toBeGreaterThanOrEqual(0);
  });

  it("leaves token counts null when the response has none", async () => {
    const noTokens: typeof fetch = () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ ok: true }) } }],
            usage: { cost: 0.001 },
          }),
        ),
      );
    const [trace] = await traces([], noTokens);
    expect(trace).toMatchObject({
      promptTokens: null,
      completionTokens: null,
      reasoningTokens: null,
      finishReason: null,
      outcome: "ok",
    });
  });

  it("classifies each way a call can fail", async () => {
    const timeout: typeof fetch = () => Promise.reject(new DOMException("x", "TimeoutError"));
    const offline: typeof fetch = () => Promise.reject(new TypeError("offline"));
    const outcomes = async (steps: StubStep[], fetchFn?: typeof fetch) =>
      (await traces(steps, fetchFn)).map((t) => t.outcome);

    expect(await outcomes([{ status: 500 }, { status: 500 }, { status: 500 }])).toEqual([
      "http-error",
      "http-error",
      "http-error",
    ]);
    expect(await outcomes([], timeout)).toEqual(["timeout", "timeout", "timeout"]);
    expect(await outcomes([], offline)).toEqual(["network", "network", "network"]);
    expect(await outcomes([{ rawContent: "not json" }, GOOD])).toEqual(["bad-json", "ok"]);
    expect(await outcomes([{ content: { wrong: 1 } }, GOOD])).toEqual(["bad-format", "ok"]);
    expect(await outcomes([{ rawContent: `{"ok":tr`, finishReason: "length" }, GOOD])).toEqual([
      "truncated",
      "ok",
    ]);
  });

  it("names the cause of a failure in the trace", async () => {
    const [bad, truncated] = [
      (await traces([{ content: { wrong: 1 } }]))[0],
      (await traces([{ rawContent: `{"ok":tr`, finishReason: "length" }]))[0],
    ];
    expect(bad?.detail).toContain("ok:");
    expect(bad?.status).toBe(200);
    expect(truncated?.finishReason).toBe("length");
    expect(truncated?.detail).toBe("The model ran out of tokens before it finished (limit 100)");
  });

  it("keeps the reply of a failed call but not of a good one", async () => {
    const [good] = await traces([GOOD]);
    expect(good?.reply).toBe("");
    const [bad] = await traces([{ rawContent: "oops, not json" }]);
    expect(bad?.reply).toBe("oops, not json");
  });

  it("cuts a long reply to the debug limit", async () => {
    const [trace] = await traces([{ rawContent: "y".repeat(DEBUG_REPLY_CHARS + 500) }]);
    expect(trace?.reply).toHaveLength(DEBUG_REPLY_CHARS);
  });

  it("never holds the API key or anything from the request", async () => {
    const secret = "SECRET-RESUME-LINE-4711";
    const stub = createLlmStub([{ status: 401 }, { content: { wrong: 1 } }, { rawContent: "no" }]);
    const seen: CallTrace[] = [];
    await chatJson(
      { ...request(), user: secret },
      { apiKey: KEY, fetchFn: stub.fetch, onCall: (t) => seen.push(t) },
    ).catch(() => undefined);
    const offline: typeof fetch = () => Promise.reject(new TypeError(`failed with ${KEY}`));
    await chatJson(
      { ...request(), user: secret },
      { apiKey: KEY, fetchFn: offline, onCall: (t) => seen.push(t) },
    ).catch(() => undefined);

    expect(seen.length).toBeGreaterThanOrEqual(6);
    const text = JSON.stringify(seen);
    expect(text).not.toContain(secret);
    expect(text).not.toContain("You are a test.");
    expect(text).not.toContain(KEY);
  });
});

describe("chatJson replies and retries", () => {
  const run = (steps: StubStep[]) => {
    const stub = createLlmStub(steps);
    return { stub, result: chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch }) };
  };

  it("finds the JSON in a code fence, in a sentence, and with braces inside strings", async () => {
    for (const rawContent of [
      '```json\n{"ok": true}\n```',
      'Here is my answer: {"ok": true} Hope that helps.',
      '{"ok": true}',
    ]) {
      const { result } = run([{ rawContent }]);
      expect((await result).value).toEqual({ ok: true });
    }
    const Text = z.object({ text: z.string() });
    const stub = createLlmStub([{ rawContent: 'Sure: {"text": "a } brace and \\" quote"} done' }]);
    const text = await chatJson(
      { ...request(), schema: Text },
      { apiKey: KEY, fetchFn: stub.fetch },
    );
    expect(text.value).toEqual({ text: 'a } brace and " quote' });
  });

  it("tries each {...} in the text until one parses", async () => {
    for (const rawContent of ['Result for {job}: {"ok": true}', '{not json} then {"ok": true}']) {
      const { result } = run([{ rawContent }]);
      expect((await result).value).toEqual({ ok: true });
    }
  });

  it("calls a reply with no JSON object a failure", async () => {
    const { result } = run([
      { rawContent: "I cannot do that." },
      { rawContent: "[1, 2]" },
      { rawContent: "{broken" },
    ]);
    await expect(result).rejects.toThrow("did not match the expected format");
  });

  it("says when the model ran out of tokens", async () => {
    const cut: StubStep = { rawContent: '{"ok": tr', finishReason: "length" };
    const { result } = run([cut, cut, cut]);
    await expect(result).rejects.toThrow(
      "The model ran out of tokens before it finished (limit 100)",
    );
  });

  it("tells the model why its last reply was rejected, from the second attempt on", async () => {
    const { stub, result } = run([
      { content: { wrong: 1 } },
      { rawContent: "not json" },
      { rawContent: '{"ok":tr', finishReason: "length" },
    ]);
    await result.catch(() => undefined);
    const users = stub.calls.map((call) => messagesOf(call).user);
    expect(users[0]).toBe("Say ok.");
    expect(users[1]).toContain("Say ok.");
    expect(users[1]).toContain("# Your last reply was rejected");
    expect(users[1]).toContain("ok:");
    expect(users[2]).toContain("The reply is not JSON");
    expect(users[2]).not.toContain("ok:");
  });

  it("keeps the rejection note through a timeout or an HTTP error in between", async () => {
    const stub = createLlmStub([
      { rawContent: '{"ok":tr', finishReason: "length" },
      { status: 500 },
      GOOD,
    ]);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    const users = stub.calls.map((call) => messagesOf(call).user);
    expect(users[1]).toContain("cut off");
    expect(users[2]).toContain("cut off");
  });

  it("adds nothing to the request when the first failure was an HTTP error", async () => {
    const stub = createLlmStub([{ status: 500 }, GOOD]);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    expect(messagesOf(stub.calls[1]).user).toBe("Say ok.");
  });

  it("keeps the cost of the rejected attempts", async () => {
    const { result } = run([
      { content: { wrong: 1 }, costUsd: 0.004 },
      { ...GOOD, costUsd: 0.002 },
    ]);
    expect((await result).costUsd).toBeCloseTo(0.006);
  });

  it("asks only for providers that support the schema, and for the lowest reasoning effort", async () => {
    const stub = createLlmStub([GOOD]);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    expect(stub.calls[0]?.body).toMatchObject({
      provider: { require_parameters: true },
      reasoning: { effort: REASONING_EFFORT },
    });
  });

  it("explains a 404 that means no provider supports the model's structured output", async () => {
    const stub = noEndpointsStub(Infinity);
    const error = await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch }).catch(
      (e: unknown) => e,
    );
    expect(error).toMatchObject({
      message: "No provider for this model supports structured output. Pick another model.",
    });
  });

  // OpenRouter answers 404 "No endpoints found" when a model rejects a parameter and require_parameters is set.
  function noEndpointsStub(rejections: number) {
    const real = createLlmStub([GOOD]);
    const bodies: unknown[] = [];
    const fetchFn: typeof fetch = (input, init) => {
      bodies.push(JSON.parse(bodyText(init)));
      if (bodies.length <= rejections) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              error: { message: "No endpoints found that can handle the requested parameters" },
            }),
            { status: 404 },
          ),
        );
      }
      return real.fetch(input, init);
    };
    return { fetch: fetchFn, bodies };
  }

  const fallbacks: [string, number, { reasoning: boolean; temperature: boolean }][] = [
    ["a model with no reasoning", 1, { reasoning: false, temperature: true }],
    ["a model with no temperature", 2, { reasoning: true, temperature: false }],
    ["a model with neither", 3, { reasoning: false, temperature: false }],
  ];
  for (const [name, rejections, expected] of fallbacks) {
    it(`sends the call again without the parameter ${name} rejects, as one attempt`, async () => {
      const stub = noEndpointsStub(rejections);
      const result = await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
      expect(result).toEqual({ value: { ok: true }, costUsd: 0.002, attempts: 1 });
      expect(stub.bodies).toHaveLength(rejections + 1);
      const last = z.looseObject({}).parse(stub.bodies[rejections]);
      expect("reasoning" in last).toBe(expected.reasoning);
      expect("temperature" in last).toBe(expected.temperature);
    });
  }

  // A model that answers 404 whenever the request still carries a parameter it rejects.
  function pickyStub(rejects: string[]) {
    const real = createLlmStub([GOOD, GOOD, GOOD, GOOD]);
    const sent: string[][] = [];
    const fetchFn: typeof fetch = (input, init) => {
      const body = z.looseObject({}).parse(JSON.parse(bodyText(init)));
      sent.push(Object.keys(body).filter((key) => key === "reasoning" || key === "temperature"));
      if (rejects.some((key) => key in body)) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { message: "No endpoints found" } }), {
            status: 404,
          }),
        );
      }
      return real.fetch(input, init);
    };
    return { fetch: fetchFn, sent };
  }

  it("starts the next call at the variant the model accepted, so it makes no 404 calls", async () => {
    const stub = pickyStub(["reasoning"]);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    expect(stub.sent).toEqual([["temperature", "reasoning"], ["temperature"], ["temperature"]]);
  });

  it("probes a different model from the start", async () => {
    const stub = pickyStub(["reasoning"]);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    await chatJson({ ...request(), model: "other/model" }, { apiKey: KEY, fetchFn: stub.fetch });
    expect(stub.sent[2]).toEqual(["temperature", "reasoning"]);
  });

  it("probes from the start again when a remembered variant stops working", async () => {
    const stub = pickyStub(["reasoning"]);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    const gone: typeof fetch = () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: { message: "No endpoints found" } }), { status: 404 }),
      );
    await chatJson(request(), { apiKey: KEY, fetchFn: gone }).catch(() => undefined);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    expect(stub.sent.at(-2)).toEqual(["temperature", "reasoning"]);
    expect(stub.sent.at(-1)).toEqual(["temperature"]);
  });

  it("keeps require_parameters on every variant, so the schema is never ignored", async () => {
    const stub = noEndpointsStub(3);
    await chatJson(request(), { apiKey: KEY, fetchFn: stub.fetch });
    for (const body of stub.bodies) {
      expect(body).toMatchObject({
        provider: { require_parameters: true },
        response_format: { type: "json_schema" },
      });
    }
  });

  it("sends a closed JSON schema without $schema, even for a schema with transforms", async () => {
    const stub = createLlmStub([GOOD]);
    await chatJson(
      {
        ...request(),
        schema: z.object({
          ok: z.boolean().transform((b) => b),
          nested: z.object({ n: z.number() }),
        }),
      },
      { apiKey: KEY, fetchFn: stub.fetch },
    ).catch(() => undefined);
    const sent = sentSchema(stub.calls[0]);
    expect(sent).toMatchObject({ type: "object", additionalProperties: false });
    expect(JSON.stringify(sent)).not.toContain("$schema");
    expect(sent).toHaveProperty("properties.nested.additionalProperties", false);
  });

  it("sends the tailor and scorer schemas closed, with every property required", async () => {
    for (const schema of [TailorReplySchema, ScoreReplySchema]) {
      const stub = createLlmStub([]);
      await chatJson<unknown>({ ...request(), schema }, { apiKey: KEY, fetchFn: stub.fetch }).catch(
        () => undefined,
      );
      const sent = sentSchema(stub.calls[0]);
      expect(JSON.stringify(sent)).not.toContain("$schema");
      expectStrict(sent);
    }
  });
});

const AnyJsonObject = z.record(z.string(), z.unknown());

function sentSchema(call: StubCall | undefined): unknown {
  return z
    .object({
      response_format: z.object({ json_schema: z.object({ schema: z.unknown() }) }),
    })
    .parse(call?.body).response_format.json_schema.schema;
}

// Strict structured output: every object is closed and requires all of its properties.
function expectStrict(node: unknown): void {
  if (Array.isArray(node)) {
    node.forEach(expectStrict);
    return;
  }
  const object = AnyJsonObject.safeParse(node);
  if (!object.success) return;
  const properties = AnyJsonObject.safeParse(object.data.properties);
  if (properties.success) {
    expect(object.data.additionalProperties).toBe(false);
    expect([...z.array(z.string()).parse(object.data.required)].sort()).toEqual(
      Object.keys(properties.data).sort(),
    );
  }
  Object.values(object.data).forEach(expectStrict);
}

describe("listModels", () => {
  const fixture: unknown = JSON.parse(
    readFileSync(path.resolve("tests", "fixtures", "openrouter-models.json"), "utf8"),
  );
  const respond = (body: unknown, status = 200): typeof fetch =>
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })));

  it("keeps models with structured output and a fixed price, sorted, priced per million", async () => {
    const models = await listModels(respond(fixture));
    expect(models.map((m) => m.id)).toEqual([
      "anthropic/claude-haiku-5.5",
      "google/gemini-3.1-flash-lite",
      "google/gemini-3.5-flash-lite",
      "openai/gpt-4.1-mini",
    ]);
    const haiku = models[0];
    expect(haiku?.promptPerMillion).toBeCloseTo(0.1);
    expect(haiku?.completionPerMillion).toBeCloseTo(0.5);
  });

  it("asks the OpenRouter models url without a key", async () => {
    const fetchFn = respond(fixture);
    await listModels(fetchFn);
    const [url, init] = vi.mocked(fetchFn).mock.calls[0] ?? [];
    expect(url).toBe("https://openrouter.ai/api/v1/models");
    expect(new Headers(init?.headers).get("Authorization")).toBeNull();
  });

  it("throws one plain error for an HTTP error, a network error and a wrong shape", async () => {
    const offline: typeof fetch = () => Promise.reject(new TypeError("offline"));
    for (const fetchFn of [respond({}, 500), offline, respond({ wrong: true })]) {
      await expect(listModels(fetchFn)).rejects.toThrow("Could not load the model list");
    }
  });
});
