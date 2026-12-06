import { describe, expect, it } from "vitest";
import {
  formatCost,
  formatDate,
  formatModelPrice,
  formatSeconds,
  scoreTone,
  splitLines,
} from "../../src/format";

describe("format", () => {
  it("formats cost with 3 decimals", () => {
    expect(formatCost(0.0344)).toBe("$0.034");
    expect(formatCost(0)).toBe("$0.000");
  });

  it("formats a model price per million tokens", () => {
    expect(formatModelPrice(0.1, 0.5)).toBe("$0.10 in / $0.50 out per 1M tokens");
    expect(formatModelPrice(2, 10)).toBe("$2.00 in / $10.00 out per 1M tokens");
  });

  it("formats durations in seconds", () => {
    expect(formatSeconds(900)).toBe("0.9 s");
    expect(formatSeconds(4200)).toBe("4.2 s");
    expect(formatSeconds(31400)).toBe("31 s");
  });

  it("formats dates like 2 Dec 2026", () => {
    expect(formatDate("2026-12-02T10:00:00Z")).toBe("2 Dec 2026");
    expect(formatDate("2026-01-09T10:00:00Z")).toBe("9 Jan 2026");
  });

  it("splits lines, trims them and drops empty ones", () => {
    expect(splitLines(" Berlin \n\n Tel Aviv\r\n")).toEqual(["Berlin", "Tel Aviv"]);
    expect(splitLines("")).toEqual([]);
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
