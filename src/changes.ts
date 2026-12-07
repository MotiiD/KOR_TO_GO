import type { Resume } from "./model";

export type Change =
  | { kind: "headline"; before: string; after: string }
  | { kind: "summary"; before: string; after: string }
  | { kind: "city"; before: string; after: string }
  // where is the employer of an experience entry or the name of a project.
  | { kind: "bullet-reworded"; where: string; before: string; after: string }
  | { kind: "bullets-reordered"; where: string }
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

  const entries = [
    ...base.experience.map((entry) => ({
      where: entry.employer,
      before: entry.bullets,
      after: tailored.experience.find((e) => e.id === entry.id)?.bullets,
    })),
    ...base.projects.map((project) => ({
      where: project.name,
      before: project.bullets,
      after: tailored.projects.find((p) => p.id === project.id)?.bullets,
    })),
  ];
  for (const { where, before, after } of entries) {
    if (!after) continue;
    if (
      !sameOrder(
        before.map((b) => b.id),
        after.map((b) => b.id),
      )
    ) {
      changes.push({ kind: "bullets-reordered", where });
    }
    for (const bullet of before) {
      const reworded = after.find((b) => b.id === bullet.id);
      if (reworded && reworded.text !== bullet.text) {
        changes.push({ kind: "bullet-reworded", where, before: bullet.text, after: reworded.text });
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

// One short line per kind of change, for the result view.
export function summarizeChanges(changes: Change[]): string[] {
  const lines: string[] = [];
  let reworded = 0;
  for (const change of changes) {
    switch (change.kind) {
      case "headline":
        lines.push(`Headline: ${change.before} to ${change.after}`);
        break;
      case "city":
        lines.push(`City: ${change.before} to ${change.after}`);
        break;
      case "summary":
        lines.push("Summary rewritten");
        break;
      case "bullet-reworded":
        reworded += 1;
        break;
      case "bullets-reordered":
        lines.push(`Bullets reordered at ${change.where}`);
        break;
      case "skills-reordered":
        lines.push("Skills reordered");
        break;
      case "skill-added":
        lines.push(`Skill added: ${change.skill}`);
        break;
    }
  }
  if (reworded > 0)
    lines.push(reworded === 1 ? "1 bullet reworded" : `${reworded} bullets reworded`);
  return lines;
}
