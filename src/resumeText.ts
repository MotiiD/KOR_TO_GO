import type { Resume } from "./model";

export interface ResumeLine {
  kind: "name" | "headline" | "contact" | "heading" | "subheading" | "text" | "bullet";
  text: string;
}

function dates(start: string, end: string): string {
  return end ? `${start} - ${end}` : start;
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
    lines.push({ kind: "heading", text: "Summary" }, { kind: "text", text: resume.summary });
  }
  if (resume.experience.length > 0) lines.push({ kind: "heading", text: "Experience" });
  for (const entry of resume.experience) {
    lines.push({
      kind: "subheading",
      text: `${entry.title}, ${entry.employer} (${dates(entry.start, entry.end)})`,
    });
    for (const bullet of entry.bullets) lines.push({ kind: "bullet", text: bullet.text });
  }
  if (resume.skills.length > 0) {
    lines.push(
      { kind: "heading", text: "Skills" },
      { kind: "text", text: resume.skills.join(", ") },
    );
  }
  if (resume.education.length > 0) lines.push({ kind: "heading", text: "Education" });
  for (const entry of resume.education) {
    lines.push({
      kind: "subheading",
      text: `${entry.degree}, ${entry.school} (${dates(entry.start, entry.end)})`,
    });
  }
  return lines;
}

export function resumeToText(resume: Resume): string {
  return resumeToLines(resume)
    .map((line) => (line.kind === "bullet" ? `- ${line.text}` : line.text))
    .join("\n");
}
