import type { JobPosting, Resume } from "./model";

const STOP_WORDS = new Set([
  "and",
  "the",
  "for",
  "with",
  "you",
  "your",
  "our",
  "are",
  "will",
  "from",
  "that",
  "this",
  "have",
  "has",
  "was",
  "were",
  "who",
  "all",
  "any",
  "can",
  "not",
  "but",
  "its",
  "their",
  "they",
  "them",
  "into",
  "over",
  "such",
  "able",
  "work",
  "team",
  "using",
  "use",
  "per",
  "via",
  "etc",
  "new",
]);

export interface Pick {
  resumeId: string;
  reason: string;
}

function words(text: string): Set<string> {
  const found = text.toLowerCase().match(/[a-z0-9+#.]+/g) ?? [];
  return new Set(
    found
      .map((word) => word.replace(/^\.+|\.+$/g, ""))
      .filter((w) => w.length > 2 && !STOP_WORDS.has(w)),
  );
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function skillsInJob(resume: Resume, jobText: string): string[] {
  return resume.skills.filter((skill) =>
    new RegExp(`(?<!\\w)${escapeRegExp(skill)}(?!\\w)`, "i").test(jobText),
  );
}

function shared(a: Set<string>, b: Set<string>): number {
  return [...a].filter((word) => b.has(word)).length;
}

function scoreResume(resume: Resume, job: JobPosting): { score: number; skills: string[] } {
  const jobText = `${job.title}\n${job.description}`;
  const skills = skillsInJob(resume, jobText);
  const headline = shared(words(resume.headline), words(job.title));
  const bullets = shared(
    words(
      [...resume.experience, ...resume.projects]
        .flatMap((entry) => entry.bullets.map((b) => b.text))
        .join(" "),
    ),
    words(job.description),
  );
  return { score: 3 * headline + 2 * skills.length + bullets, skills };
}

function reasonFor(score: number, skills: string[]): string {
  if (skills.length > 0) {
    const names = skills.slice(0, 3).join(", ");
    const count =
      skills.length === 1 ? "1 of your skills appears" : `${skills.length} of your skills appear`;
    return `Closest match: ${count} in the job (${names})`;
  }
  if (score > 0)
    return "Closest match: your headline and experience share the most words with the job";
  return "No clear match, so this is your first resume";
}

// Local and free: keyword overlap between the job and each resume. Ties go to the first resume.
export function pickBaseResume(job: JobPosting, resumes: Resume[]): Pick | null {
  let best: { resume: Resume; score: number; skills: string[] } | null = null;
  for (const resume of resumes) {
    const result = scoreResume(resume, job);
    if (!best || result.score > best.score) best = { resume, ...result };
  }
  return best && { resumeId: best.resume.id, reason: reasonFor(best.score, best.skills) };
}
