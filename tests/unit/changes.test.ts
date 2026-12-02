import { describe, expect, it } from "vitest";
import { listChanges } from "../../src/changes";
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
