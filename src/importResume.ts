import { IMPORT_MAX_TOKENS, IMPORT_TEMPERATURE } from "./config";
import { chatJson, type ChatOptions } from "./llm/openrouter";
import { ResumeImportSchema, type Resume, type ResumeImport } from "./model";
import { numbersIn } from "./numbers";
import importPrompt from "./prompts/import.txt?raw";

export interface ImportedResume {
  // A draft: nothing is saved until the user has checked it and pressed Save.
  resume: Resume;
  leftOut: string[];
  warnings: string[];
  costUsd: number;
}

function draftText(data: ResumeImport): string {
  return [
    ...Object.values(data.contact),
    data.headline,
    data.city,
    data.summary,
    ...data.experience.flatMap((e) => [e.employer, e.title, e.start, e.end, ...e.bullets]),
    ...data.projects.flatMap((p) => [p.name, p.link, ...p.bullets]),
    ...data.skills,
    ...data.education.flatMap((e) => [e.school, e.degree, e.start, e.end]),
    ...data.certifications.flatMap((c) => [c.name, c.issuer, c.date]),
    ...data.languages.flatMap((l) => [l.name, l.level]),
  ].join("\n");
}

// Rule 9: every number in the draft has to be in the file. A mismatch is listed, not silently fixed, because the user is checking the draft anyway.
function numberWarnings(data: ResumeImport, source: string): string[] {
  const inFile = numbersIn(source);
  const missing = [...numbersIn(draftText(data))].filter((n) => !inFile.has(n));
  return missing.length === 0 ? [] : [`Not found in your file: ${missing.join(", ")}`];
}

function toResume(data: ResumeImport): Resume {
  return {
    id: crypto.randomUUID(),
    label: data.headline.trim(),
    contact: data.contact,
    headline: data.headline.trim(),
    city: data.city.trim(),
    summary: data.summary.trim(),
    experience: data.experience.map((entry, i) => ({
      id: `exp-${i + 1}`,
      employer: entry.employer.trim(),
      title: entry.title.trim(),
      start: entry.start.trim(),
      end: entry.end.trim(),
      bullets: entry.bullets
        .map((text) => text.trim())
        .filter((text) => text !== "")
        .map((text, b) => ({ id: `b-${i + 1}-${b + 1}`, text })),
    })),
    projects: data.projects.map((project, i) => ({
      id: `proj-${i + 1}`,
      name: project.name.trim(),
      link: project.link.trim(),
      bullets: project.bullets
        .map((text) => text.trim())
        .filter((text) => text !== "")
        .map((text, b) => ({ id: `b-proj-${i + 1}-${b + 1}`, text })),
    })),
    skills: data.skills.map((skill) => skill.trim()).filter((skill) => skill !== ""),
    education: data.education.map((entry, i) => ({
      id: `edu-${i + 1}`,
      school: entry.school.trim(),
      degree: entry.degree.trim(),
      start: entry.start.trim(),
      end: entry.end.trim(),
    })),
    certifications: data.certifications.map((cert, i) => ({
      id: `cert-${i + 1}`,
      name: cert.name.trim(),
      issuer: cert.issuer.trim(),
      date: cert.date.trim(),
    })),
    languages: data.languages.map((language, i) => ({
      id: `lang-${i + 1}`,
      name: language.name.trim(),
      level: language.level.trim(),
    })),
  };
}

export async function importResume(
  text: string,
  model: string,
  opts: ChatOptions,
): Promise<ImportedResume> {
  const { value, costUsd } = await chatJson(
    {
      purpose: "import",
      model,
      system: importPrompt,
      user: `# Resume text\n${text}`,
      schema: ResumeImportSchema,
      temperature: IMPORT_TEMPERATURE,
      maxTokens: IMPORT_MAX_TOKENS,
    },
    opts,
  );
  return {
    resume: toResume(value),
    leftOut: value.leftOut.map((line) => line.trim()).filter((line) => line !== ""),
    warnings: numberWarnings(value, text),
    costUsd,
  };
}
