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
// Sizes are in half-points and spacing in twentieths of a point, as Word stores them.
const BODY = 19;
const SIZES: Record<ResumeLine["kind"], number> = {
  name: 32,
  headline: 22,
  contact: BODY,
  heading: 21,
  subheading: BODY,
  text: BODY,
  bullet: BODY,
};
const SPACE_BEFORE: Record<ResumeLine["kind"], number> = {
  name: 0,
  headline: 20,
  contact: 20,
  heading: 140,
  subheading: 60,
  text: 20,
  bullet: 10,
};
const CENTERED = new Set<ResumeLine["kind"]>(["name", "headline", "contact", "heading"]);
const BOLD = new Set<ResumeLine["kind"]>(["name", "headline", "heading"]);

function run(options: IRunOptions): TextRun {
  return new TextRun({ font: FONT, ...options });
}

function paragraph(line: ResumeLine): Paragraph {
  const size = SIZES[line.kind];
  const isBold = BOLD.has(line.kind);
  const children = [
    ...(line.lead ? [run({ text: line.lead, bold: true, size })] : []),
    run({ text: line.text, bold: isBold, size }),
  ];
  return new Paragraph({
    children,
    // Real list bullets, so a parser sees list items rather than a "-" typed into text.
    bullet: line.kind === "bullet" ? { level: 0 } : undefined,
    alignment: CENTERED.has(line.kind) ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { before: SPACE_BEFORE[line.kind], after: line.kind === "heading" ? 60 : 10 },
    border:
      line.kind === "heading"
        ? { bottom: { style: BorderStyle.SINGLE, size: 4, space: 1, color: "000000" } }
        : undefined,
  });
}

// The same lines as the PDF and the scorer's text, as editable Word paragraphs on A4 with narrow margins.
export async function buildDocx(resume: Resume): Promise<Uint8Array> {
  const doc = new Document({
    title: `${resume.contact.fullName} - ${resume.headline}`,
    creator: resume.contact.fullName,
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 },
            margin: { top: 620, bottom: 620, left: 760, right: 760 },
          },
        },
        children: resumeToLines(resume).map(paragraph),
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
