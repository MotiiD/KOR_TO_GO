import { describe, expect, it } from "vitest";
import { SCORER_MAX_TOKENS, SCORER_TEMPERATURE } from "../../src/config";
import { score } from "../../src/scorer";
import { makeJob, makeResume, makeScoreReply } from "../helpers/factories";
import { createLlmStub, messagesOf } from "../helpers/llmStub";

describe("score", () => {
  it("sends only the job and the resume as plain text", async () => {
    const stub = createLlmStub([
      { content: makeScoreReply(72, ["Mention Docker"]), costUsd: 0.002 },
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
    expect(result.value).toEqual({ score: 72, suggestions: ["Mention Docker"] });
  });

  it("rejects a score outside 0 to 100 and more than 8 suggestions", async () => {
    for (const reply of [
      makeScoreReply(101),
      makeScoreReply(
        50,
        Array.from({ length: 9 }, () => "x"),
      ),
    ]) {
      const stub = createLlmStub([{ content: reply }, { content: reply }, { content: reply }]);
      await expect(
        score(makeJob(), makeResume(), "m", { apiKey: "k", fetchFn: stub.fetch }),
      ).rejects.toThrow("did not match");
    }
  });
});
