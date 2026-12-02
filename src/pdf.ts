import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { PDF_PAGE_SIZE } from "./config";
import type { Resume } from "./model";
import { resumeToLines, type ResumeLine } from "./resumeText";

const MARGIN = 50;
const BULLET = "\u2022";
const BULLET_INDENT = 14;

interface Style {
  size: number;
  gapBefore: number;
  rule?: boolean;
}

const STYLES: Record<ResumeLine["kind"], Style> = {
  name: { size: 20, gapBefore: 0 },
  headline: { size: 12, gapBefore: 4 },
  contact: { size: 9, gapBefore: 4 },
  heading: { size: 11, gapBefore: 16, rule: true },
  subheading: { size: 10, gapBefore: 8 },
  text: { size: 10, gapBefore: 4 },
  bullet: { size: 10, gapBefore: 3 },
};

// pdf-lib's standard fonts only draw WinAnsi characters, so anything else is mapped to a plain one.
function toWinAnsi(text: string, font: PDFFont): string {
  const supported = new Set(font.getCharacterSet());
  const mapped = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ");
  return Array.from(mapped)
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      if (supported.has(code)) return char;
      const plain = char.normalize("NFKD").replace(/\p{Diacritic}/gu, "");
      return Array.from(plain).every((c) => supported.has(c.codePointAt(0) ?? 0)) ? plain : "?";
    })
    .join("");
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter((w) => w !== "")) {
    const attempt = current === "" ? word : `${current} ${word}`;
    if (current !== "" && font.widthOfTextAtSize(attempt, size) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = attempt;
    }
  }
  if (current !== "") lines.push(current);
  return lines;
}

// One column of selectable text: a screener parses it the same way it reads resumeToText.
export async function buildPdf(resume: Resume): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle(`${resume.contact.fullName} - ${resume.headline}`.slice(0, 200));

  const [width, height] = PDF_PAGE_SIZE;
  let page = doc.addPage(PDF_PAGE_SIZE);
  let y = height - MARGIN;

  for (const line of resumeToLines(resume)) {
    const { size, gapBefore, rule } = STYLES[line.kind];
    const indent = line.kind === "bullet" ? BULLET_INDENT : 0;
    const text = toWinAnsi(line.text, font);
    const rows = wrap(text, font, size, width - 2 * MARGIN - indent);
    const lineHeight = size * 1.3;

    rows.forEach((row, index) => {
      if (y - lineHeight - (index === 0 ? gapBefore : 0) < MARGIN) {
        page = doc.addPage(PDF_PAGE_SIZE);
        y = height - MARGIN;
      } else if (index === 0) {
        y -= gapBefore;
      }
      y -= lineHeight;
      if (line.kind === "bullet" && index === 0) {
        page.drawText(BULLET, { x: MARGIN, y, size, font });
      }
      page.drawText(row, { x: MARGIN + indent, y, size, font, color: rgb(0.06, 0.09, 0.16) });
    });
    if (rule) {
      page.drawLine({
        start: { x: MARGIN, y: y - 3 },
        end: { x: width - MARGIN, y: y - 3 },
        thickness: 0.5,
        color: rgb(0.6, 0.64, 0.7),
      });
    }
  }
  return doc.save();
}

function sanitize(part: string): string {
  return part.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
}

// Matvey Dubrovsky + Backend Developer -> Matvey_D_Backend_Developer.pdf
export function pdfFileName(fullName: string, jobTitle: string): string {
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
  return `${parts.join("_")}.pdf`;
}
