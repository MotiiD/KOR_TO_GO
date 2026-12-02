import { describe, expect, it } from "vitest";
import { formatCost, formatDate, scoreTone } from "../../src/format";

describe("format", () => {
  it("formats cost with 3 decimals", () => {
    expect(formatCost(0.0344)).toBe("$0.034");
    expect(formatCost(0)).toBe("$0.000");
  });

  it("formats dates like 2 Dec 2026", () => {
    expect(formatDate("2026-12-02T10:00:00Z")).toBe("2 Dec 2026");
    expect(formatDate("2026-01-09T10:00:00Z")).toBe("9 Jan 2026");
  });

  it("maps scores to tones at the boundaries", () => {
    expect(scoreTone(80)).toBe("pass");
    expect(scoreTone(100)).toBe("pass");
    expect(scoreTone(79)).toBe("close");
    expect(scoreTone(60)).toBe("close");
    expect(scoreTone(59)).toBe("low");
    expect(scoreTone(0)).toBe("low");
  });
});
