import { describe, expect, it } from "vitest";
import { TAILOR_MAX_TOKENS, TAILOR_TEMPERATURE } from "../../src/config";
import { tailor } from "../../src/tailor";
import {
  makeFullResume,
  makeJob,
  makeProfile,
  makeResume,
  makeTailorReply,
} from "../helpers/factories";
import { createLlmStub, messagesOf } from "../helpers/llmStub";

const base = makeResume();
const job = makeJob();

function input(overrides: Partial<Parameters<typeof tailor>[0]> = {}) {
  return { job, base, profile: makeProfile(), previous: null, suggestions: [], ...overrides };
}

describe("tailor", () => {
  it("sends the job and the resume, and parses the reply", async () => {
    const stub = createLlmStub([{ content: makeTailorReply(base), costUsd: 0.004 }]);
    const result = await tailor(input(), "my/tailor", { apiKey: "k", fetchFn: stub.fetch });

    const { system, user } = messagesOf(stub.calls[0]);
    expect(stub.calls[0]?.model).toBe("my/tailor");
    expect(user).toContain(job.title);
    expect(user).toContain(job.description);
    expect(user).toContain("Northwind Logistics");
    expect(user).toContain("b-northwind-1");
    expect(user).toContain("Willing to work in: Berlin, Lisbon");
    expect(system).toContain("career coach");
    expect(user).not.toContain("screener's suggestions");
    expect(result.costUsd).toBe(0.004);
    expect(result.value.headline).toBe(base.headline);
  });

  it("sends the resume as compact JSON", async () => {
    const stub = createLlmStub([{ content: makeTailorReply(base) }]);
    await tailor(input({ previous: base }), "m", { apiKey: "k", fetchFn: stub.fetch });
    const { user } = messagesOf(stub.calls[0]);
    expect(user).not.toMatch(/\n\s+"/);
    expect(user).toContain(JSON.stringify(base));
  });

  it("asks with the configured temperature and token limit", async () => {
    const stub = createLlmStub([{ content: makeTailorReply(base) }]);
    await tailor(input(), "my/tailor", { apiKey: "k", fetchFn: stub.fetch });
    expect(stub.calls[0]?.body).toMatchObject({
      temperature: TAILOR_TEMPERATURE,
      max_tokens: TAILOR_MAX_TOKENS,
    });
  });

  it("includes the last version and the suggestions from round 2", async () => {
    const stub = createLlmStub([{ content: makeTailorReply(base) }]);
    const previous = makeResume({ headline: "Platform Engineer" });
    await tailor(
      input({ previous, suggestions: ["Mention Docker", "Use the job's word API"] }),
      "m",
      {
        apiKey: "k",
        fetchFn: stub.fetch,
      },
    );
    const { user } = messagesOf(stub.calls[0]);
    expect(user).toContain("Platform Engineer");
    expect(user).toContain("- Mention Docker\n- Use the job's word API");
  });

  it("rejects a reply that does not match the schema", async () => {
    const wrong = { content: { headline: "x" } };
    const stub = createLlmStub([wrong, wrong, wrong]);
    await expect(tailor(input(), "m", { apiKey: "k", fetchFn: stub.fetch })).rejects.toThrow(
      "did not match",
    );
  });
});

describe("tailor with projects", () => {
  it("sends the projects with their ids, and the prompt says they work like experience", async () => {
    const full = makeFullResume();
    const stub = createLlmStub([{ content: makeTailorReply(full) }]);
    await tailor(
      { job, base: full, profile: makeProfile(), previous: null, suggestions: [] },
      "m",
      { apiKey: "k", fetchFn: stub.fetch },
    );
    const { system, user } = messagesOf(stub.calls[0]);
    expect(user).toContain("proj-route-planner");
    expect(user).toContain("b-route-2");
    expect(system).toContain("Projects work like experience");
  });

  it("rejects a reply that has no projects field", async () => {
    const withoutProjects = Object.fromEntries(
      Object.entries(makeTailorReply(makeResume())).filter(([key]) => key !== "projects"),
    );
    const bad = { content: withoutProjects };
    const stub = createLlmStub([bad, bad, bad]);
    await expect(
      tailor(
        { job, base: makeResume(), profile: makeProfile(), previous: null, suggestions: [] },
        "m",
        { apiKey: "k", fetchFn: stub.fetch },
      ),
    ).rejects.toThrow("did not match");
  });
});
