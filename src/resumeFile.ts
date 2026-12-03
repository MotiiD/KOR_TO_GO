import { buildDocx } from "./docx";
import { resumeFileName } from "./fileName";
import type { OutputFormat, Resume } from "./model";
import { buildPdf } from "./pdf";

export interface ResumeFile {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
}

const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export async function buildResumeFile(
  resume: Resume,
  jobTitle: string,
  format: OutputFormat,
): Promise<ResumeFile> {
  const fileName = resumeFileName(resume.contact.fullName, jobTitle, format);
  if (format === "pdf") {
    return { bytes: await buildPdf(resume), fileName, mimeType: "application/pdf" };
  }
  return { bytes: await buildDocx(resume), fileName, mimeType: DOCX_TYPE };
}
