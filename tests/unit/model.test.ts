import { describe, expect, it } from "vitest";
import { SAME_MODELS_MESSAGE } from "../../src/config";
import {
  FlagSchema,
  HistoryRecordSchema,
  JobPostingSchema,
  ResumeSchema,
  RoundSchema,
  SettingsSchema,
} from "../../src/model";
import {
  makeFullResume,
  makeHistoryRecord,
  makeJob,
  makeResume,
  makeSettings,
  withoutSections,
} from "../helpers/factories";

describe("model", () => {
  it("parses a valid resume, job and settings", () => {
    expect(ResumeSchema.parse(makeResume()).contact.fullName).toBe("Alex Rivera");
    expect(JobPostingSchema.parse(makeJob()).site).toBe("lever");
    expect(SettingsSchema.parse(makeSettings()).tailorModel).toBe("tailor/model");
  });

  it("defaults the file format to docx and only accepts docx or pdf", () => {
    expect(SettingsSchema.parse(makeSettings()).outputFormat).toBe("docx");
    expect(SettingsSchema.parse(makeSettings({ outputFormat: "pdf" })).outputFormat).toBe("pdf");
    expect(SettingsSchema.safeParse({ ...makeSettings(), outputFormat: "odt" }).success).toBe(
      false,
    );
  });

  it("loads settings saved before the debug switch as debug off", () => {
    const old = { apiKey: "k", tailorModel: "a", scorerModel: "b" };
    expect(SettingsSchema.parse(old).debug).toBe(false);
    expect(SettingsSchema.parse(makeSettings({ debug: true })).debug).toBe(true);
  });

  it("loads rounds saved before rounds were timed with a duration of 0", () => {
    expect(RoundSchema.parse({ round: 1, score: 70, costUsd: 0.01 }).ms).toBe(0);
  });

  it("trims the API key", () => {
    expect(SettingsSchema.parse(makeSettings({ apiKey: "  sk-or-test-key\n" })).apiKey).toBe(
      "sk-or-test-key",
    );
  });

  it("rejects settings with the same model for both", () => {
    const result = SettingsSchema.safeParse(
      makeSettings({ tailorModel: "same/model", scorerModel: "same/model" }),
    );
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(SAME_MODELS_MESSAGE);
  });

  it("rejects a resume with a bullet that has no id", () => {
    const resume = makeResume();
    const experience = resume.experience.map((entry, index) =>
      index === 0
        ? { ...entry, bullets: entry.bullets.map((b, i) => (i === 0 ? { text: b.text } : b)) }
        : entry,
    );
    expect(ResumeSchema.safeParse({ ...resume, experience }).success).toBe(false);
  });

  it("rejects an empty employer and an entry with no bullets", () => {
    const resume = makeResume();
    const first = resume.experience[0];
    if (!first) throw new Error("fixture has no experience");
    expect(
      ResumeSchema.safeParse({ ...resume, experience: [{ ...first, employer: " " }] }).success,
    ).toBe(false);
    expect(
      ResumeSchema.safeParse({ ...resume, experience: [{ ...first, bullets: [] }] }).success,
    ).toBe(false);
  });

  it("only accepts the three flag statuses", () => {
    const flag = { id: "f1", skill: "PostgreSQL", closeTo: "MySQL", status: "pending" };
    expect(FlagSchema.safeParse(flag).success).toBe(true);
    expect(FlagSchema.safeParse({ ...flag, status: "maybe" }).success).toBe(false);
  });

  it("requires every history field", () => {
    expect(HistoryRecordSchema.safeParse({ url: "x" }).success).toBe(false);
  });

  describe("resume sections", () => {
    it("loads a resume saved before the sections existed, with them empty", () => {
      const parsed = ResumeSchema.parse(withoutSections(makeResume()));
      expect(parsed.projects).toEqual([]);
      expect(parsed.certifications).toEqual([]);
      expect(parsed.languages).toEqual([]);
    });

    it("loads a history record whose resumes have no sections", () => {
      const record = makeHistoryRecord();
      const old = {
        ...record,
        baseResume: withoutSections(record.baseResume),
        finalResume: withoutSections(record.finalResume),
      };
      const parsed = HistoryRecordSchema.parse(old);
      expect(parsed.finalResume.projects).toEqual([]);
    });

    it("loads a history record saved before the scorer listed missing requirements", () => {
      const old = Object.fromEntries(
        Object.entries(makeHistoryRecord({ missing: ["x"] })).filter(([key]) => key !== "missing"),
      );
      expect(HistoryRecordSchema.parse(old).missing).toEqual([]);
    });

    it("keeps the sections of a full resume", () => {
      const resume = ResumeSchema.parse(makeFullResume());
      expect(resume.projects.map((p) => p.name)).toEqual(["Route Planner", "Invoice Bot"]);
      expect(resume.certifications).toHaveLength(2);
      expect(resume.languages.map((l) => l.name)).toEqual(["English", "Portuguese", "Spanish"]);
    });

    it("needs a bullet in a project, a name in each entry and an issuer in a certification", () => {
      const full = makeFullResume();
      const message = (resume: object) => {
        const result = ResumeSchema.safeParse(resume);
        return result.success ? null : result.error.issues[0]?.message;
      };
      expect(message({ ...full, projects: [{ ...full.projects[0], bullets: [] }] })).toBe(
        "Add at least one bullet",
      );
      expect(message({ ...full, projects: [{ ...full.projects[0], name: " " }] })).toBe("Required");
      expect(message({ ...full, certifications: [{ ...full.certifications[0], name: "" }] })).toBe(
        "Required",
      );
      expect(
        message({ ...full, certifications: [{ ...full.certifications[0], issuer: "" }] }),
      ).toBe("Required");
      expect(message({ ...full, languages: [{ ...full.languages[0], name: "" }] })).toBe(
        "Required",
      );
    });

    it("allows an empty link, date and level", () => {
      const full = makeFullResume();
      expect(ResumeSchema.safeParse(full).success).toBe(true);
      expect(full.projects[1]?.link).toBe("");
      expect(full.certifications[1]?.date).toBe("");
      expect(full.languages[2]?.level).toBe("");
    });
  });
});
