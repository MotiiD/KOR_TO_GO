import { describe, expect, it } from "vitest";
import { DEFAULT_SCORER_MODEL, DEFAULT_TAILOR_MODEL } from "../../src/config";
import { SettingsSchema } from "../../src/model";

describe("default models", () => {
  it('differ from each other, so "Use recommended models" can always be saved', () => {
    expect(DEFAULT_TAILOR_MODEL).not.toBe(DEFAULT_SCORER_MODEL);
    expect(
      SettingsSchema.safeParse({
        apiKey: "",
        tailorModel: DEFAULT_TAILOR_MODEL,
        scorerModel: DEFAULT_SCORER_MODEL,
      }).success,
    ).toBe(true);
  });
});
