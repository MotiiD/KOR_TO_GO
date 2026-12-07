import { describe, expect, it } from "vitest";
import { listChanges, summarizeChanges } from "../../src/changes";
import { makeFullResume, makeResume } from "../helpers/factories";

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
        where: "Northwind Logistics",
        before: base.experience[0]?.bullets[0]?.text,
        after: "Built APIs.",
      },
    ]);
  });

  it("detects reordered bullets", () => {
    const tailored = withExperience((bullets) => [...bullets].reverse());
    expect(listChanges(base, tailored)).toEqual([
      { kind: "bullets-reordered", where: "Northwind Logistics" },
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
        { kind: "bullet-reworded", where: "E", before: "a", after: "b" },
        { kind: "bullet-reworded", where: "E", before: "c", after: "d" },
        { kind: "bullets-reordered", where: "E" },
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
      summarizeChanges([{ kind: "bullet-reworded", where: "E", before: "a", after: "b" }]),
    ).toEqual(["1 bullet reworded"]);
    expect(summarizeChanges([])).toEqual([]);
  });
});

describe("listChanges for projects", () => {
  const full = makeFullResume();
  const withProject = (
    mutate: (bullets: { id: string; text: string }[]) => { id: string; text: string }[],
  ) => {
    const [first, ...rest] = full.projects;
    if (!first) throw new Error("fixture has no project");
    return makeFullResume({ projects: [{ ...first, bullets: mutate(first.bullets) }, ...rest] });
  };

  it("lists a reworded project bullet with the project's name", () => {
    const tailored = withProject((bullets) =>
      bullets.map((b, i) => (i === 0 ? { ...b, text: "Planner." } : b)),
    );
    expect(listChanges(full, tailored)).toEqual([
      {
        kind: "bullet-reworded",
        where: "Route Planner",
        before: full.projects[0]?.bullets[0]?.text,
        after: "Planner.",
      },
    ]);
  });

  it("lists reordered project bullets and says where", () => {
    const changes = listChanges(
      full,
      withProject((bullets) => [...bullets].reverse()),
    );
    expect(changes).toEqual([{ kind: "bullets-reordered", where: "Route Planner" }]);
    expect(summarizeChanges(changes)).toEqual(["Bullets reordered at Route Planner"]);
  });

  it("returns nothing for an unchanged full resume", () => {
    expect(listChanges(full, makeFullResume())).toEqual([]);
  });
});
