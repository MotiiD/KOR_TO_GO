import { z } from "zod";
import {
  DEFAULT_OUTPUT_FORMAT,
  DEFAULT_SCORER_MODEL,
  DEFAULT_TAILOR_MODEL,
  MAX_MISSING,
  MAX_SUGGESTIONS,
  OUTPUT_FORMATS,
  SAME_MODELS_MESSAGE,
} from "./config";

const required = z.string().trim().min(1, "Required");

export const ContactSchema = z.object({
  fullName: z.string(),
  email: z.string(),
  phone: z.string(),
  linkedinUrl: z.string(),
});

export const BulletSchema = z.object({ id: required, text: required });

export const ExperienceSchema = z.object({
  id: required,
  employer: required,
  title: required,
  start: required,
  end: z.string(),
  bullets: z.array(BulletSchema).min(1, "Add at least one bullet"),
});

export const EducationSchema = z.object({
  id: required,
  school: required,
  degree: required,
  start: z.string(),
  end: z.string(),
});

export const ProjectSchema = z.object({
  id: required,
  name: required,
  link: z.string(),
  bullets: z.array(BulletSchema).min(1, "Add at least one bullet"),
});

export const CertificationSchema = z.object({
  id: required,
  name: required,
  issuer: required,
  date: z.string(),
});

export const LanguageSchema = z.object({ id: required, name: required, level: z.string() });

export const ResumeSchema = z.object({
  id: required,
  label: required,
  contact: ContactSchema,
  headline: required,
  city: z.string(),
  summary: z.string(),
  experience: z.array(ExperienceSchema),
  // Saved resumes from before these sections existed have none.
  projects: z.array(ProjectSchema).default([]),
  skills: z.array(required),
  education: z.array(EducationSchema),
  certifications: z.array(CertificationSchema).default([]),
  languages: z.array(LanguageSchema).default([]),
});
export type Resume = z.infer<typeof ResumeSchema>;
export type Bullet = z.infer<typeof BulletSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Certification = z.infer<typeof CertificationSchema>;
export type Language = z.infer<typeof LanguageSchema>;

export const ProfileSchema = z.object({
  fullName: z.string(),
  email: z.string(),
  phone: z.string(),
  linkedinUrl: z.string(),
  city: z.string(),
  willingCities: z.array(z.string()),
  openToRelocation: z.boolean(),
});
export type Profile = z.infer<typeof ProfileSchema>;

export const OutputFormatSchema = z.enum(OUTPUT_FORMATS);
export type OutputFormat = z.infer<typeof OutputFormatSchema>;

export const SettingsSchema = z
  .object({
    apiKey: z.string().trim(),
    // Settings saved before this option existed have no format, so it falls back to the default.
    outputFormat: OutputFormatSchema.default(DEFAULT_OUTPUT_FORMAT),
    tailorModel: required,
    scorerModel: required,
    debug: z.boolean().default(false),
  })
  .refine((s) => s.tailorModel !== s.scorerModel, {
    error: SAME_MODELS_MESSAGE,
    path: ["scorerModel"],
  });
export type Settings = z.infer<typeof SettingsSchema>;

export const SiteSchema = z.enum(["linkedin", "greenhouse", "lever", "generic", "pasted"]);

export const JobPostingSchema = z.object({
  url: required,
  site: SiteSchema,
  title: required,
  company: required,
  location: z.string(),
  description: required,
});
export type JobPosting = z.infer<typeof JobPostingSchema>;

export const FlagSchema = z.object({
  id: required,
  skill: required,
  closeTo: required,
  status: z.enum(["pending", "approved", "removed"]),
});
export type Flag = z.infer<typeof FlagSchema>;

export const OutcomeSchema = z.enum(["target-reached", "best-of-rounds", "cost-limit", "failed"]);
export type Outcome = z.infer<typeof OutcomeSchema>;

export const RoundSchema = z.object({
  round: z.number().int(),
  score: z.number(),
  costUsd: z.number(),
  // Records saved before rounds were timed have no duration.
  ms: z.number().default(0),
});
export type Round = z.infer<typeof RoundSchema>;

export const RunSchema = z.object({
  id: required,
  jobUrl: required,
  jobTitle: z.string(),
  resumeId: required,
  startedAt: z.string(),
  status: z.enum(["tailoring", "scoring", ...OutcomeSchema.options]),
  round: z.number().int(),
  costUsd: z.number(),
  rounds: z.array(RoundSchema),
  error: z.string().nullable(),
});
export type Run = z.infer<typeof RunSchema>;

export function isActiveStatus(status: Run["status"]): status is "tailoring" | "scoring" {
  return status === "tailoring" || status === "scoring";
}

export const HistoryStatusSchema = z.enum(["tailored", "applied", "rejected"]);
export type HistoryStatus = z.infer<typeof HistoryStatusSchema>;

export const HistoryRecordSchema = z.object({
  url: required,
  job: JobPostingSchema,
  date: z.string(),
  baseResume: ResumeSchema,
  finalResume: ResumeSchema,
  score: z.number(),
  gaps: z.array(z.string()),
  // Records saved before the scorer listed what the resume can't fix have none.
  missing: z.array(z.string()).default([]),
  costUsd: z.number(),
  rounds: z.array(RoundSchema),
  outcome: OutcomeSchema,
  error: z.string().nullable(),
  flags: z.array(FlagSchema),
  reverts: z.array(z.string()),
  status: HistoryStatusSchema,
});
export type HistoryRecord = z.infer<typeof HistoryRecordSchema>;

// The tailor returns only what it may change. Employers, titles, dates and education are facts, so the reply has nowhere to carry a changed one.
export const TailorReplySchema = z.object({
  headline: z.string(),
  summary: z.string(),
  city: z.string(),
  experience: z.array(
    z.object({
      id: z.string().describe("The id of the experience entry, copied from the resume"),
      bullets: z.array(
        z.object({
          sourceId: z.string().describe("The id of the resume bullet this one rewrites"),
          text: z.string(),
        }),
      ),
    }),
  ),
  projects: z.array(
    z.object({
      id: z.string().describe("The id of the project, copied from the resume"),
      bullets: z.array(
        z.object({
          sourceId: z.string().describe("The id of the project bullet this one rewrites"),
          text: z.string(),
        }),
      ),
    }),
  ),
  skills: z.array(
    z.object({
      name: z.string(),
      closeTo: z
        .string()
        .nullable()
        .describe("For a skill you add: the candidate's existing skill it sits next to, else null"),
    }),
  ),
});
export type TailorReply = z.infer<typeof TailorReplySchema>;

// A score a little off the scale or a ninth suggestion is not a wrong answer, so the schema accepts it and normalizes it.
export const ScoreReplySchema = z.object({
  score: z
    .number()
    .describe("A whole number from 0 to 100")
    .transform((n) => Math.min(100, Math.max(0, Math.round(n)))),
  suggestions: z
    .array(z.string())
    .describe(`At most ${MAX_SUGGESTIONS} concrete changes`)
    .transform((list) => list.slice(0, MAX_SUGGESTIONS)),
  missing: z
    .array(z.string())
    .describe(
      `At most ${MAX_MISSING} job requirements the resume lacks and that rewording can't honestly fix`,
    )
    .transform((list) => list.slice(0, MAX_MISSING)),
});
export type ScoreReply = z.infer<typeof ScoreReplySchema>;
// What the model reads out of a resume file. Ids are made in code, and leftOut holds what the resume model has no place for.
export const ResumeImportSchema = z.object({
  contact: ContactSchema,
  headline: z.string().describe("The role the person applies for, as written at the top"),
  city: z.string(),
  summary: z.string(),
  experience: z.array(
    z.object({
      employer: z.string(),
      title: z.string(),
      start: z.string(),
      end: z.string().describe("As written, for example Present"),
      bullets: z.array(z.string()),
    }),
  ),
  projects: z.array(z.object({ name: z.string(), link: z.string(), bullets: z.array(z.string()) })),
  skills: z.array(z.string()),
  education: z.array(
    z.object({ school: z.string(), degree: z.string(), start: z.string(), end: z.string() }),
  ),
  certifications: z.array(z.object({ name: z.string(), issuer: z.string(), date: z.string() })),
  languages: z.array(z.object({ name: z.string(), level: z.string() })),
  leftOut: z
    .array(z.string())
    .describe("Text that has no place above, such as interests or publications, copied as written"),
});
export type ResumeImport = z.infer<typeof ResumeImportSchema>;

export const emptyProfile: Profile = {
  fullName: "",
  email: "",
  phone: "",
  linkedinUrl: "",
  city: "",
  willingCities: [],
  openToRelocation: false,
};

export const defaultSettings: Settings = {
  apiKey: "",
  outputFormat: DEFAULT_OUTPUT_FORMAT,
  tailorModel: DEFAULT_TAILOR_MODEL,
  scorerModel: DEFAULT_SCORER_MODEL,
  debug: false,
};

export const CallPurposeSchema = z.enum(["tailor", "scorer", "import"]);
export type CallPurpose = z.infer<typeof CallPurposeSchema>;

// What the debug log keeps about one model call. It never holds the key or the request.
export const CallTraceSchema = z.object({
  kind: z.literal("call"),
  at: z.string(),
  purpose: CallPurposeSchema,
  model: z.string(),
  attempt: z.number().int(),
  ms: z.number(),
  status: z.number().nullable(),
  finishReason: z.string().nullable(),
  promptTokens: z.number().nullable(),
  completionTokens: z.number().nullable(),
  reasoningTokens: z.number().nullable(),
  costUsd: z.number(),
  outcome: z.enum([
    "ok",
    "http-error",
    "timeout",
    "network",
    "bad-json",
    "bad-format",
    "truncated",
  ]),
  detail: z.string(),
  reply: z.string(),
});
export type CallTrace = z.infer<typeof CallTraceSchema>;

// What the debug log keeps about one page read: counts and lengths, never page text.
export const ReadReportSchema = z.object({
  kind: z.literal("read"),
  at: z.string(),
  url: z.string(),
  adapter: SiteSchema.exclude(["pasted"]).nullable(),
  script: z.enum(["answered", "injected", "missing"]),
  waitedMs: z.number(),
  probes: z.array(z.object({ name: z.string(), found: z.number(), chars: z.number() })),
  outcome: z.enum(["read", "empty", "too-short", "not-a-job"]),
});
export type ReadReport = z.infer<typeof ReadReportSchema>;

// The part of a read report that only the page itself can tell: the content script sends it back with its answer.
export const PageReadSchema = ReadReportSchema.pick({
  adapter: true,
  waitedMs: true,
  probes: true,
  outcome: true,
});
export type PageRead = z.infer<typeof PageReadSchema>;
export type Probe = ReadReport["probes"][number];

export const DebugEntrySchema = z.discriminatedUnion("kind", [CallTraceSchema, ReadReportSchema]);
export type DebugEntry = z.infer<typeof DebugEntrySchema>;
