import type { OutputFormat } from "./model";

function sanitize(part: string): string {
  return part.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
}

// Matvey Dubrovsky + Backend Developer + docx -> Matvey_D_Backend_Developer.docx
export function resumeFileName(fullName: string, jobTitle: string, format: OutputFormat): string {
  const words = fullName
    .split(/\s+/)
    .map(sanitize)
    .filter((w) => w !== "");
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const initial = last ? Array.from(last)[0]?.toUpperCase() : undefined;
  const parts = [first ?? "Resume", initial, sanitize(jobTitle)].filter(
    (part): part is string => part !== undefined && part !== "",
  );
  return `${parts.join("_")}.${format}`;
}
