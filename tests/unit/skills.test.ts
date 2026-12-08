import { describe, expect, it } from "vitest";
import { areUnrelated, FAMILIES } from "../../src/skills";

describe("areUnrelated", () => {
  it("is false for two skills of one family, in any case", () => {
    expect(areUnrelated("PostgreSQL", "mysql")).toBe(false);
    expect(areUnrelated("Vue", "React")).toBe(false);
    expect(areUnrelated("Kubernetes", "Docker")).toBe(false);
    expect(areUnrelated("React", "TypeScript")).toBe(false);
  });

  it("is true for two known skills of different families", () => {
    expect(areUnrelated("HTML", "TypeScript")).toBe(true);
    expect(areUnrelated("Airflow", "Docker")).toBe(true);
    expect(areUnrelated("CSS", "TypeScript")).toBe(true);
  });

  it("is false when either skill is not in the table", () => {
    expect(areUnrelated("Zig-Lang", "Docker")).toBe(false);
    expect(areUnrelated("Docker", "Zig-Lang")).toBe(false);
    expect(areUnrelated("Foo", "Bar")).toBe(false);
  });

  it("lists every name under one family only, in lower case", () => {
    const names = Object.values(FAMILIES).flat();
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((name) => name === name.trim().toLowerCase())).toBe(true);
  });

  it("treats the members of one family as related", () => {
    expect(areUnrelated("Node.js", "Express")).toBe(false);
    expect(areUnrelated("SQL", "Spark")).toBe(true);
  });
});
