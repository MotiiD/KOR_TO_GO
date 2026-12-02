import { describe, expect, it } from "vitest";
import { listChanges, summarizeChanges } from "../../src/changes";
import { makeResume } from "../helpers/factories";

const base = makeResume();

function withExperience(
  mutate: (bullets: { id: string; text: string }[]) => { id: string; text: string }[],
) {
  const [first, ...rest] = base.experience;
  if (!first) throw new Error("fixture has no experience");
  return makeResume({ experience: [{ ...first, bullets: mutate(first.bullets) }, ...rest] });
}

describe("listChanges", () => {
  it("returns nothing for an unchanged resume", () => {
    expect(listChanges(base, makeResume())).toEqual([]);
  });

  it("detects headline, summary and city changes", () => {
    const tailored = makeResume({ headline: "Platform Engineer", summary: "New.", city: "Berlin" });
    expect(listChanges(base, tailored)).toEqual([
      { kind: "headline", before: "Backend Developer", after: "Platform Engineer" },
      { kind: "summary", before: base.summary, after: "New." },
      { kind: "city", before: "Lisbon", after: "Berlin" },
    ]);
  });

  it("detects a reworded bullet", () => {
    const tailored = withExperience((bullets) =>
      bullets.map((b, i) => (i === 0 ? { ...b, text: "Built APIs." } : b)),
    );
    expect(listChanges(base, tailored)).toEqual([
      {
        kind: "bullet-reworded",
        employer: "Northwind Logistics",
        before: base.experience[0]?.bullets[0]?.text,
        after: "Built APIs.",
      },
    ]);
  });

  it("detects reordered bullets", () => {
    const tailored = withExperience((bullets) => [...bullets].reverse());
    expect(listChanges(base, tailored)).toEqual([
      { kind: "bullets-reordered", employer: "Northwind Logistics" },
    ]);
  });

  it("detects reordered and added skills", () => {
    const tailored = makeResume({
      skills: ["MySQL", "TypeScript", "Node.js", "Python", "Docker", "REST APIs", "PostgreSQL"],
    });
    expect(listChanges(base, tailored)).toEqual([
      { kind: "skills-reordered" },
      { kind: "skill-added", skill: "PostgreSQL" },
    ]);
  });

  it("does not call an added skill a reorder", () => {
    const tailored = makeResume({ skills: [...base.skills, "PostgreSQL"] });
    expect(listChanges(base, tailored)).toEqual([{ kind: "skill-added", skill: "PostgreSQL" }]);
  });
});

describe("summarizeChanges", () => {
  it("writes one line per kind and counts reworded bullets", () => {
    expect(
      summarizeChanges([
        { kind: "headline", before: "A", after: "B" },
        { kind: "summary", before: "x", after: "y" },
        { kind: "city", before: "Lisbon", after: "Berlin" },
        { kind: "bullet-reworded", employer: "E", before: "a", after: "b" },
        { kind: "bullet-reworded", employer: "E", before: "c", after: "d" },
        { kind: "bullets-reordered", employer: "E" },
        { kind: "skills-reordered" },
        { kind: "skill-added", skill: "Vue" },
      ]),
    ).toEqual([
      "Headline: A to B",
      "Summary rewritten",
      "City: Lisbon to Berlin",
      "Bullets reordered at E",
      "Skills reordered",
      "Skill added: Vue",
      "2 bullets reworded",
    ]);
    expect(
      summarizeChanges([{ kind: "bullet-reworded", employer: "E", before: "a", after: "b" }]),
    ).toEqual(["1 bullet reworded"]);
    expect(summarizeChanges([])).toEqual([]);
  });
});
