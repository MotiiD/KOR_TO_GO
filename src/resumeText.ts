import type { Resume } from "./model";

export interface ResumeLine {
  kind: "name" | "headline" | "contact" | "heading" | "subheading" | "text" | "bullet";
  // The bold part at the start of a line, such as a job title; `text` is the rest.
  lead?: string;
  text: string;
}

function dates(start: string, end: string): string {
  return start && end ? `${start}-${end}` : start || end;
}

// "Senior Developer" + " - Acme | 2021-Present": the title in bold, then the employer and the dates.
function entryLine(lead: string, org: string, start: string, end: string): ResumeLine {
  const when = dates(start, end);
  return { kind: "subheading", lead, text: ` - ${org}${when ? ` | ${when}` : ""}` };
}

// One layout for everything: the scorer reads these lines as text, and the PDF and the DOCX draw the same lines.
export function resumeToLines(resume: Resume): ResumeLine[] {
  const { contact } = resume;
  const lines: ResumeLine[] = [
    { kind: "name", text: contact.fullName },
    { kind: "headline", text: resume.headline },
    {
      kind: "contact",
      text: [resume.city, contact.email, contact.phone, contact.linkedinUrl]
        .filter((part) => part !== "")
        .join(" | "),
    },
  ];
  if (resume.summary) {
    lines.push({ kind: "heading", text: "SUMMARY" }, { kind: "text", text: resume.summary });
  }
  if (resume.skills.length > 0) {
    lines.push(
      { kind: "heading", text: "SKILLS" },
      { kind: "text", text: resume.skills.join(", ") },
    );
  }
  if (resume.experience.length > 0) lines.push({ kind: "heading", text: "EXPERIENCE" });
  for (const entry of resume.experience) {
    lines.push(entryLine(entry.title, entry.employer, entry.start, entry.end));
    for (const bullet of entry.bullets) lines.push({ kind: "bullet", text: bullet.text });
  }
  if (resume.projects.length > 0) lines.push({ kind: "heading", text: "PROJECTS" });
  for (const project of resume.projects) {
    lines.push({
      kind: "subheading",
      lead: project.name,
      text: project.link ? ` - ${project.link}` : "",
    });
    for (const bullet of project.bullets) lines.push({ kind: "bullet", text: bullet.text });
  }
  if (resume.education.length > 0) lines.push({ kind: "heading", text: "EDUCATION" });
  for (const entry of resume.education) {
    lines.push(entryLine(entry.degree, entry.school, entry.start, entry.end));
  }
  if (resume.certifications.length > 0) lines.push({ kind: "heading", text: "CERTIFICATIONS" });
  for (const cert of resume.certifications) {
    lines.push({
      kind: "subheading",
      lead: cert.name,
      text: ` - ${cert.issuer}${cert.date ? ` | ${cert.date}` : ""}`,
    });
  }
  if (resume.languages.length > 0) {
    lines.push(
      { kind: "heading", text: "LANGUAGES" },
      {
        kind: "text",
        text: resume.languages
          .map((language) =>
            language.level ? `${language.name} (${language.level})` : language.name,
          )
          .join(", "),
      },
    );
  }
  return lines;
}

export function lineText(line: ResumeLine): string {
  return `${line.lead ?? ""}${line.text}`;
}

export function resumeToText(resume: Resume): string {
  return resumeToLines(resume)
    .map((line) => (line.kind === "bullet" ? `- ${line.text}` : lineText(line)))
    .join("\n");
}
