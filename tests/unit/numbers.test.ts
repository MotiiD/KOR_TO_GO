import { describe, expect, it } from "vitest";
import { numbersIn } from "../../src/numbers";

describe("numbersIn", () => {
  it("finds integers, decimals and thousands separators, and not words", () => {
    expect([...numbersIn("Cut 40% in 2.5 years for 1,000 users, five teams")].sort()).toEqual([
      "1000",
      "2.5",
      "40",
    ]);
  });

  it("returns nothing for text without digits", () => {
    expect(numbersIn("no numbers here").size).toBe(0);
  });
});
