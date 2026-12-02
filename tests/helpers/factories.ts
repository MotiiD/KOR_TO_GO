import { JobPostingSchema, ProfileSchema, ResumeSchema, SettingsSchema } from "../../src/model";
import type { HistoryRecord, JobPosting, Profile, Resume, Settings } from "../../src/model";
import { readFileSync } from "node:fs";
import path from "node:path";

const alexRivera: unknown = JSON.parse(
  readFileSync(path.resolve("tests", "fixtures", "resumes", "alex-rivera.json"), "utf8"),
);

export function makeResume(overrides: Partial<Resume> = {}): Resume {
  return { ...ResumeSchema.parse(alexRivera), ...overrides };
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

export function makeProfile(overrides: Partial<Profile> = {}): Profile {
  return {
    ...ProfileSchema.parse({
      fullName: "Alex Rivera",
      email: "alex.rivera@example.com",
      phone: "+351 555 0100",
      linkedinUrl: "https://www.linkedin.com/in/alex-rivera-example",
      city: "Lisbon",
      willingCities: ["Berlin", "Lisbon"],
      openToRelocation: true,
    }),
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
    costUsd: 0.02,
    rounds: [{ round: 1, score: 82, costUsd: 0.02 }],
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
