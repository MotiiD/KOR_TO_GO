import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  TextRun,
  type IRunOptions,
} from "docx";
import type { Resume } from "./model";
import { resumeToLines, type ResumeLine } from "./resumeText";

const FONT = "Calibri";
const SIZES: Record<ResumeLine["kind"], number> = {
  name: 40,
  headline: 24,
  contact: 18,
  heading: 22,
  subheading: 20,
  text: 20,
  bullet: 20,
};

function paragraph(line: ResumeLine): Paragraph {
  const isBold = line.kind === "name" || line.kind === "heading" || line.kind === "subheading";
  const run: IRunOptions = { text: line.text, bold: isBold, size: SIZES[line.kind], font: FONT };
  return new Paragraph({
    children: [new TextRun(run)],
    // Real list bullets, so a parser sees list items rather than a "-" typed into text.
    bullet: line.kind === "bullet" ? { level: 0 } : undefined,
    alignment: AlignmentType.LEFT,
    spacing: { before: line.kind === "heading" ? 240 : line.kind === "name" ? 0 : 80 },
    border:
      line.kind === "heading"
        ? { bottom: { style: BorderStyle.SINGLE, size: 4, space: 1, color: "94A3B8" } }
        : undefined,
  });
}

// The same lines as the PDF and the scorer's text, as editable Word paragraphs.
export async function buildDocx(resume: Resume): Promise<Uint8Array> {
  const doc = new Document({
    title: `${resume.contact.fullName} - ${resume.headline}`,
    creator: resume.contact.fullName,
    sections: [{ children: resumeToLines(resume).map(paragraph) }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
