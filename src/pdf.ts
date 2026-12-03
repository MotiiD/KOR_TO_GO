import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { PDF_PAGE_SIZE } from "./config";
import type { Resume } from "./model";
import { lineText, resumeToLines, type ResumeLine } from "./resumeText";

// Narrow margins and small type, so a full resume fits on one page: 1.3 cm sides, 1.1 cm top and bottom.
const MARGIN_X = 38;
const MARGIN_Y = 31;
const BULLET = "\u2022";
const BULLET_INDENT = 12;
const INK = rgb(0, 0, 0);

interface Style {
  size: number;
  gapBefore: number;
  bold?: boolean;
  center?: boolean;
  rule?: boolean;
}

// Minimal: centered header, centered caps headings with a thin rule, left-aligned body.
const STYLES: Record<ResumeLine["kind"], Style> = {
  name: { size: 16, gapBefore: 0, bold: true, center: true },
  headline: { size: 11, gapBefore: 2, bold: true, center: true },
  contact: { size: 9.5, gapBefore: 2, center: true },
  heading: { size: 10.5, gapBefore: 9, bold: true, center: true, rule: true },
  subheading: { size: 9.5, gapBefore: 4 },
  text: { size: 9.5, gapBefore: 2 },
  bullet: { size: 9.5, gapBefore: 1 },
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
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(`${resume.contact.fullName} - ${resume.headline}`.slice(0, 200));

  const [width, height] = PDF_PAGE_SIZE;
  let page = doc.addPage(PDF_PAGE_SIZE);
  let y = height - MARGIN_Y;

  for (const line of resumeToLines(resume)) {
    const { size, gapBefore, center, rule } = STYLES[line.kind];
    const font = STYLES[line.kind].bold ? bold : regular;
    const indent = line.kind === "bullet" ? BULLET_INDENT : 0;
    const lead = line.lead ? toWinAnsi(line.lead, bold) : "";
    const text = toWinAnsi(lineText(line), font);
    // Widths are measured in bold, the wider face, so a line with a bold lead never overflows.
    const rows = wrap(text, line.lead ? bold : font, size, width - 2 * MARGIN_X - indent);
    const lineHeight = size * 1.25;

    // How many characters of each row belong to the bold lead; a long lead can wrap onto later rows.
    let consumed = 0;
    rows.forEach((row, index) => {
      const boldChars = Math.min(Math.max(lead.length - consumed, 0), row.length);
      consumed += row.length + 1;
      if (y - lineHeight - (index === 0 ? gapBefore : 0) < MARGIN_Y) {
        page = doc.addPage(PDF_PAGE_SIZE);
        y = height - MARGIN_Y;
      } else if (index === 0) {
        y -= gapBefore;
      }
      y -= lineHeight;
      if (line.kind === "bullet" && index === 0) {
        page.drawText(BULLET, { x: MARGIN_X, y, size, font, color: INK });
      }
      if (boldChars > 0) {
        const boldPart = row.slice(0, boldChars);
        page.drawText(boldPart, { x: MARGIN_X, y, size, font: bold, color: INK });
        const x = MARGIN_X + bold.widthOfTextAtSize(boldPart, size);
        page.drawText(row.slice(boldChars), { x, y, size, font: regular, color: INK });
        return;
      }
      const rowWidth = font.widthOfTextAtSize(row, size);
      const x = center ? (width - rowWidth) / 2 : MARGIN_X + indent;
      page.drawText(row, { x, y, size, font, color: INK });
    });
    if (rule) {
      page.drawLine({
        start: { x: MARGIN_X, y: y - 2.5 },
        end: { x: width - MARGIN_X, y: y - 2.5 },
        thickness: 0.5,
        color: INK,
      });
      y -= 2;
    }
  }
  return doc.save();
}
