import { cityFor } from "./city";
import { numbersIn } from "./numbers";
import { areUnrelated } from "./skills";
import type { Bullet, Flag, JobPosting, Profile, Resume, TailorReply } from "./model";

export interface GuardContext {
  job: JobPosting;
  profile: Profile;
}

export interface GuardResult {
  resume: Resume;
  flags: Flag[];
  reverts: string[];
}

// Contact details and the city are left out: a phone number must not license "served 351 customers".
function claimsText(resume: Resume): string {
  return [
    resume.headline,
    resume.summary,
    ...resume.experience.flatMap((e) => [
      e.employer,
      e.title,
      e.start,
      e.end,
      ...e.bullets.map((b) => b.text),
    ]),
    // A link is left out like contact details: its digits must not license a number.
    ...resume.projects.flatMap((p) => [p.name, ...p.bullets.map((b) => b.text)]),
    ...resume.skills,
    ...resume.education.flatMap((e) => [e.school, e.degree, e.start, e.end]),
    ...resume.certifications.flatMap((c) => [c.name, c.issuer, c.date]),
    ...resume.languages.flatMap((l) => [l.name, l.level]),
  ].join("\n");
}

function addsNumber(text: string, allowed: Set<string>): boolean {
  return [...numbersIn(text)].some((n) => !allowed.has(n));
}

function excerpt(text: string): string {
  return text.length > 60 ? `${text.slice(0, 57)}...` : text;
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

interface BulletEntry {
  id: string;
  bullets: Bullet[];
}

// Experience entries and projects work the same way: the reply carries only their bullets, so names, employers, titles and dates stay the base's.
function guardBulletEntries<E extends BulletEntry>(
  base: E[],
  reply: TailorReply["experience"],
  describe: { what: string; labelOf: (entry: E) => string },
  allowed: Set<string>,
  reverts: string[],
): E[] {
  const baseIds = new Set(base.map((entry) => entry.id));
  for (const entry of reply) {
    if (!baseIds.has(entry.id)) {
      reverts.push(`Dropped ${describe.what} that is not in your resume: ${entry.id}`);
    }
  }

  return base.map((entry) => {
    const proposed = reply.find((r) => r.id === entry.id);
    if (!proposed) reverts.push(`Restored ${describe.labelOf(entry)}, which the tailor left out`);

    const baseBullets = new Map(entry.bullets.map((b) => [b.id, b]));
    const used = new Set<string>();
    const bullets: Bullet[] = [];
    for (const bullet of proposed?.bullets ?? []) {
      const original = baseBullets.get(bullet.sourceId);
      if (!original || used.has(bullet.sourceId)) {
        reverts.push(
          `Dropped a bullet that does not come from your resume: ${excerpt(bullet.text)}`,
        );
        continue;
      }
      used.add(bullet.sourceId);
      const text = bullet.text.trim();
      if (text === "" || addsNumber(text, allowed)) {
        reverts.push(`Reverted a bullet that added a number: ${excerpt(text)}`);
        bullets.push(original);
      } else {
        bullets.push({ id: original.id, text });
      }
    }
    for (const original of entry.bullets) {
      if (used.has(original.id)) continue;
      if (proposed)
        reverts.push(`Restored a bullet the tailor left out: ${excerpt(original.text)}`);
      bullets.push(original);
    }
    return { ...entry, bullets };
  });
}

function guardSkills(
  base: string[],
  reply: TailorReply["skills"],
  allowed: Set<string>,
  reverts: string[],
): { skills: string[]; flags: Flag[] } {
  const byName = new Map(base.map((skill) => [skill.toLowerCase(), skill]));
  const skills: string[] = [];
  const flags: Flag[] = [];
  const seen = new Set<string>();

  for (const proposed of reply) {
    const name = proposed.name.trim();
    const key = name.toLowerCase();
    if (name === "" || seen.has(key)) continue;
    seen.add(key);

    const existing = byName.get(key);
    if (existing) {
      skills.push(existing);
      continue;
    }
    const closeTo = byName.get(proposed.closeTo?.trim().toLowerCase() ?? "");
    if (!closeTo || addsNumber(name, allowed)) {
      reverts.push(`Dropped the skill ${name}: it is not close to a skill you have`);
      continue;
    }
    if (areUnrelated(name, closeTo)) {
      reverts.push(`Dropped the skill ${name}: it is not close to ${closeTo}`);
      continue;
    }
    skills.push(name);
    // The index keeps ids unique even when two names reduce to the same slug, such as C++ and C#.
    flags.push({
      id: `skill-${flags.length}-${slug(name)}`,
      skill: name,
      closeTo,
      status: "pending",
    });
  }
  for (const skill of base) {
    if (!seen.has(skill.toLowerCase())) skills.push(skill);
  }
  return { skills, flags };
}

// Code, not the prompt, keeps the tailored resume honest: it is built from the base and takes from the reply only what the rules allow.
export function guard(base: Resume, reply: TailorReply, ctx: GuardContext): GuardResult {
  const reverts: string[] = [];
  const allowed = numbersIn(claimsText(base));
  const headlineAllowed = new Set([...allowed, ...numbersIn(ctx.job.title)]);

  const headline = reply.headline.trim();
  const headlineOk = headline !== "" && !addsNumber(headline, headlineAllowed);
  if (!headlineOk) reverts.push("Kept your headline: the tailored one was empty or added a number");

  const summary = reply.summary.trim();
  const summaryOk = summary !== "" && !addsNumber(summary, allowed);
  if (!summaryOk) reverts.push("Kept your summary: the tailored one was empty or added a number");

  const city = cityFor(ctx.job.location, ctx.profile, base.city);
  if (reply.city.trim() !== city && reply.city.trim() !== base.city) {
    reverts.push(`Kept the city ${city}: the tailor wanted ${reply.city.trim()}`);
  }

  const experience = guardBulletEntries(
    base.experience,
    reply.experience,
    { what: "an experience entry", labelOf: (entry) => entry.employer },
    allowed,
    reverts,
  );
  const projects = guardBulletEntries(
    base.projects,
    reply.projects,
    { what: "a project", labelOf: (entry) => entry.name },
    allowed,
    reverts,
  );
  const { skills, flags } = guardSkills(base.skills, reply.skills, allowed, reverts);

  return {
    resume: {
      ...base,
      headline: headlineOk ? headline : base.headline,
      summary: summaryOk ? summary : base.summary,
      city,
      experience,
      projects,
      skills,
    },
    flags,
    reverts,
  };
}
