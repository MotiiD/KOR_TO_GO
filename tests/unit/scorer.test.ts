import { describe, expect, it } from "vitest";
import { SCORER_MAX_TOKENS, SCORER_TEMPERATURE } from "../../src/config";
import { score } from "../../src/scorer";
import { makeFullResume, makeJob, makeResume, makeScoreReply } from "../helpers/factories";
import { createLlmStub, messagesOf } from "../helpers/llmStub";

describe("score", () => {
  it("sends only the job and the resume as plain text", async () => {
    const stub = createLlmStub([
      {
        content: makeScoreReply(72, ["Mention Docker"], ["A degree in logistics"]),
        costUsd: 0.002,
      },
    ]);
    const tailored = makeResume({ headline: "Backend Developer" });
    const result = await score(makeJob(), tailored, "my/scorer", {
      apiKey: "k",
      fetchFn: stub.fetch,
    });

    const { system, user } = messagesOf(stub.calls[0]);
    expect(stub.calls[0]?.model).toBe("my/scorer");
    expect(system).toContain("HR/ATS");
    expect(user).toContain("Backend Developer");
    expect(user).toContain("Northwind Logistics");
    expect(user).toContain("- Built REST APIs");
    expect(user).not.toContain('"experience"');
    expect(user).not.toContain("b-northwind-1");
    expect(user).not.toContain("{");
    expect(stub.calls[0]?.body).toMatchObject({
      temperature: SCORER_TEMPERATURE,
      max_tokens: SCORER_MAX_TOKENS,
    });
    expect(result.value).toEqual({
      score: 72,
      suggestions: ["Mention Docker"],
      missing: ["A degree in logistics"],
    });
  });

  it("shows the scorer the projects, certifications and languages", async () => {
    const stub = createLlmStub([{ content: makeScoreReply(70) }]);
    await score(makeJob(), makeFullResume(), "m", { apiKey: "k", fetchFn: stub.fetch });
    const { user } = messagesOf(stub.calls[0]);
    expect(user).toContain("PROJECTS");
    expect(user).toContain("- Added a PostgreSQL cache that made repeated routes 5 times faster.");
    expect(user).toContain("CERTIFICATIONS");
    expect(user).toContain("Professional Scrum Master I - Scrum.org");
    expect(user).toContain("LANGUAGES");
  });

  it("normalizes a score off the scale and cuts extra suggestions instead of failing", async () => {
    const nine = Array.from({ length: 9 }, (_, i) => `change ${i + 1}`);
    const seven = Array.from({ length: 7 }, (_, i) => `missing ${i + 1}`);
    const cases: [number, number][] = [
      [101, 100],
      [104.6, 100],
      [-3, 0],
      [78.5, 79],
      [72.4, 72],
    ];
    for (const [raw, expected] of cases) {
      const stub = createLlmStub([{ content: { score: raw, suggestions: nine, missing: seven } }]);
      const result = await score(makeJob(), makeResume(), "m", {
        apiKey: "k",
        fetchFn: stub.fetch,
      });
      expect(result.value.score).toBe(expected);
      expect(result.value.suggestions).toEqual(nine.slice(0, 8));
      expect(result.value.missing).toEqual(seven.slice(0, 5));
      expect(result.attempts).toBe(1);
    }
  });

  it("still rejects a reply with no score", async () => {
    const wrong = { content: { suggestions: [], missing: [] } };
    const stub = createLlmStub([wrong, wrong, wrong]);
    await expect(
      score(makeJob(), makeResume(), "m", { apiKey: "k", fetchFn: stub.fetch }),
    ).rejects.toThrow("did not match");
  });
});
