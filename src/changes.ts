import type { Resume } from "./model";

export type Change =
  | { kind: "headline"; before: string; after: string }
  | { kind: "summary"; before: string; after: string }
  | { kind: "city"; before: string; after: string }
  | { kind: "bullet-reworded"; employer: string; before: string; after: string }
  | { kind: "bullets-reordered"; employer: string }
  | { kind: "skills-reordered" }
  | { kind: "skill-added"; skill: string };

function sameOrder(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i]);
}

// What the tailor changed, as the result view shows it. Facts never change, so only the editable parts are compared.
export function listChanges(base: Resume, tailored: Resume): Change[] {
  const changes: Change[] = [];
  if (base.headline !== tailored.headline) {
    changes.push({ kind: "headline", before: base.headline, after: tailored.headline });
  }
  if (base.summary !== tailored.summary) {
    changes.push({ kind: "summary", before: base.summary, after: tailored.summary });
  }
  if (base.city !== tailored.city) {
    changes.push({ kind: "city", before: base.city, after: tailored.city });
  }

  for (const entry of base.experience) {
    const after = tailored.experience.find((e) => e.id === entry.id);
    if (!after) continue;
    if (
      !sameOrder(
        entry.bullets.map((b) => b.id),
        after.bullets.map((b) => b.id),
      )
    ) {
      changes.push({ kind: "bullets-reordered", employer: entry.employer });
    }
    for (const bullet of entry.bullets) {
      const reworded = after.bullets.find((b) => b.id === bullet.id);
      if (reworded && reworded.text !== bullet.text) {
        changes.push({
          kind: "bullet-reworded",
          employer: entry.employer,
          before: bullet.text,
          after: reworded.text,
        });
      }
    }
  }

  const added = tailored.skills.filter((skill) => !base.skills.includes(skill));
  const kept = tailored.skills.filter((skill) => base.skills.includes(skill));
  if (
    !sameOrder(
      base.skills.filter((skill) => kept.includes(skill)),
      kept,
    )
  ) {
    changes.push({ kind: "skills-reordered" });
  }
  for (const skill of added) changes.push({ kind: "skill-added", skill });
  return changes;
}
