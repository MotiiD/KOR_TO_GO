import { JobPostingSchema, ProfileSchema, ResumeSchema, SettingsSchema } from "../../src/model";
import type {
  HistoryRecord,
  JobPosting,
  Profile,
  Resume,
  ResumeImport,
  Run,
  ScoreReply,
  Settings,
  TailorReply,
} from "../../src/model";
import { readFileSync } from "node:fs";
import path from "node:path";

function readFixture(folder: string, file: string): unknown {
  return JSON.parse(readFileSync(path.resolve("tests", "fixtures", folder, file), "utf8"));
}

const alexRivera = readFixture("resumes", "alex-rivera.json");

export function makeResume(overrides: Partial<Resume> = {}): Resume {
  return { ...ResumeSchema.parse(alexRivera), ...overrides };
}

// The fictional person with a project, certification and language entries, for the sections.
export function makeFullResume(overrides: Partial<Resume> = {}): Resume {
  return { ...ResumeSchema.parse(readFixture("resumes", "alex-rivera-full.json")), ...overrides };
}

// A resume as it was saved before projects, certifications and languages existed.
export function withoutSections(resume: Resume): Record<string, unknown> {
  const newer = ["projects", "certifications", "languages"];
  return Object.fromEntries(Object.entries(resume).filter(([key]) => !newer.includes(key)));
}

export function makeFrontendResume(): Resume {
  return makeResume({
    id: "resume-frontend",
    label: "Frontend",
    headline: "Frontend Engineer",
    skills: ["React", "CSS", "HTML", "TypeScript"],
    experience: [
      {
        id: "e1",
        employer: "Paperlane",
        title: "Frontend Engineer",
        start: "2020",
        end: "Present",
        bullets: [{ id: "b1", text: "Built accessible React interfaces and a design system." }],
      },
    ],
  });
}

// A tailor reply that returns the base resume as it is. Tests change the part they care about.
export function makeTailorReply(
  base: Resume = makeResume(),
  overrides: Partial<TailorReply> = {},
): TailorReply {
  return {
    headline: base.headline,
    summary: base.summary,
    city: base.city,
    experience: base.experience.map((e) => ({
      id: e.id,
      bullets: e.bullets.map((b) => ({ sourceId: b.id, text: b.text })),
    })),
    projects: base.projects.map((p) => ({
      id: p.id,
      bullets: p.bullets.map((b) => ({ sourceId: b.id, text: b.text })),
    })),
    skills: base.skills.map((name) => ({ name, closeTo: null })),
    ...overrides,
  };
}

// What the import model would read out of a file that holds this resume.
export function makeImportReply(
  resume: Resume = makeResume(),
  overrides: Partial<ResumeImport> = {},
): ResumeImport {
  return {
    contact: resume.contact,
    headline: resume.headline,
    city: resume.city,
    summary: resume.summary,
    experience: resume.experience.map((e) => ({
      employer: e.employer,
      title: e.title,
      start: e.start,
      end: e.end,
      bullets: e.bullets.map((b) => b.text),
    })),
    projects: resume.projects.map(({ name, link, bullets }) => ({
      name,
      link,
      bullets: bullets.map((b) => b.text),
    })),
    skills: resume.skills,
    education: resume.education.map(({ school, degree, start, end }) => ({
      school,
      degree,
      start,
      end,
    })),
    certifications: resume.certifications.map(({ name, issuer, date }) => ({ name, issuer, date })),
    languages: resume.languages.map(({ name, level }) => ({ name, level })),
    leftOut: [],
    ...overrides,
  };
}

export function makeRun(overrides: Partial<Run> = {}): Run {
  return {
    id: "run-1",
    jobUrl: makeJob().url,
    jobTitle: "Backend Developer",
    resumeId: "resume-backend",
    startedAt: "2026-12-02T10:00:00Z",
    status: "tailoring",
    round: 1,
    costUsd: 0,
    rounds: [],
    error: null,
    ...overrides,
  };
}

export function makeScoreReply(
  score: number,
  suggestions: string[] = [],
  missing: string[] = [],
): ScoreReply {
  return { score, suggestions, missing };
}

export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    ...ProfileSchema.parse(readFixture("profiles", "alex-rivera.json")),
    ...overrides,
  };
}

export function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    ...SettingsSchema.parse({
      apiKey: "sk-or-test-key",
      tailorModel: "tailor/model",
      scorerModel: "scorer/model",
    }),
    ...overrides,
  };
}

export function makeHistoryRecord(overrides: Partial<HistoryRecord> = {}): HistoryRecord {
  const resume = makeResume();
  const job = makeJob();
  return {
    url: job.url,
    job,
    date: "2026-12-02T10:00:00Z",
    baseResume: resume,
    finalResume: resume,
    score: 82,
    gaps: [],
    missing: [],
    costUsd: 0.02,
    rounds: [{ round: 1, score: 82, costUsd: 0.02, ms: 1000 }],
    outcome: "target-reached",
    error: null,
    flags: [],
    reverts: [],
    status: "tailored",
    ...overrides,
  };
}

export function makeJob(overrides: Partial<JobPosting> = {}): JobPosting {
  return {
    ...JobPostingSchema.parse({
      url: "https://jobs.lever.co/acme-example/0b1c2d3e-0000-4000-8000-000000000001",
      site: "lever",
      title: "Backend Developer",
      company: "Acme Example",
      location: "Berlin, Germany",
      description:
        "We are looking for a Backend Developer to build and run our TypeScript and Node.js APIs. You will own PostgreSQL schemas, write tests, and work with Docker in CI. " +
        "You have 3+ years of experience building REST APIs and care about reliable data pipelines.",
    }),
    ...overrides,
  };
}
