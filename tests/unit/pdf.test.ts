// @vitest-environment node
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { buildPdf, pdfFileName } from "../../src/pdf";
import { makeResume } from "../helpers/factories";

async function textOf(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/\s+/g, " ");
}

describe("pdfFileName", () => {
  it("uses the first name, the last initial and the job title", () => {
    expect(pdfFileName("Matvey Dubrovsky", "Backend Developer")).toBe(
      "Matvey_D_Backend_Developer.pdf",
    );
  });

  it("turns punctuation and extra spaces into single underscores", () => {
    expect(pdfFileName("  Matvey   Dubrovsky ", "Sr. Backend Developer (Remote) / EMEA!")).toBe(
      "Matvey_D_Sr_Backend_Developer_Remote_EMEA.pdf",
    );
    expect(pdfFileName("Mary Jane Watson", "Dev")).toBe("Mary_W_Dev.pdf");
  });

  it("handles a one-word name and an empty name or title", () => {
    expect(pdfFileName("Matvey", "Backend Developer")).toBe("Matvey_Backend_Developer.pdf");
    expect(pdfFileName("", "Backend Developer")).toBe("Resume_Backend_Developer.pdf");
    expect(pdfFileName("Matvey Dubrovsky", "")).toBe("Matvey_D.pdf");
  });

  it("keeps letters outside Latin-1 and drops symbols", () => {
    expect(pdfFileName("Алекс Иванов", "Разработчик 2")).toBe("Алекс_И_Разработчик_2.pdf");
    expect(pdfFileName("José Núñez", "Développeur → Backend")).toBe(
      "José_N_Développeur_Backend.pdf",
    );
  });
});

describe("buildPdf", () => {
  it("makes one A4 page in Helvetica for the fixture resume", async () => {
    const bytes = await buildPdf(makeResume());
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28);
    expect(height).toBeCloseTo(841.89);

    const fonts = new Set<string>();
    for (const [, object] of doc.context.enumerateIndirectObjects()) {
      if (object instanceof PDFDict && object.get(PDFName.of("Type")) === PDFName.of("Font")) {
        fonts.add(String(object.get(PDFName.of("BaseFont"))));
      }
    }
    expect([...fonts]).toEqual(["/Helvetica"]);
  });

  it("starts with the PDF header", async () => {
    const bytes = await buildPdf(makeResume());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });

  it("adds pages for a long resume", async () => {
    const [first] = makeResume().experience;
    if (!first) throw new Error("fixture has no experience");
    const bullets = Array.from({ length: 40 }, (_, i) => ({
      id: `b${i}`,
      text: `Bullet number ${i} about building reliable services for customers across several markets.`,
    }));
    const doc = await PDFDocument.load(
      await buildPdf(makeResume({ experience: [{ ...first, bullets }] })),
    );
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(2);
  });

  it("contains the text of every section, as selectable text", async () => {
    const resume = makeResume();
    const text = await textOf(await buildPdf(resume));
    expect(text).toContain("Alex Rivera");
    expect(text).toContain(resume.headline);
    expect(text).toContain("alex.rivera@example.com");
    for (const entry of resume.experience) {
      expect(text).toContain(entry.employer);
      for (const bullet of entry.bullets) expect(text).toContain(bullet.text);
    }
    for (const skill of resume.skills) expect(text).toContain(skill);
    expect(text).toContain("University of Porto");
    expect(text.indexOf("Summary")).toBeLessThan(text.indexOf("Experience"));
    expect(text.indexOf("Experience")).toBeLessThan(text.indexOf("Skills"));
  });

  it("turns line breaks and tabs inside a text into single spaces", async () => {
    const [first] = makeResume().experience;
    if (!first) throw new Error("fixture has no experience");
    const resume = makeResume({
      summary: "Line one.\nLine two.\r\nLine\tthree.",
      experience: [
        { ...first, bullets: [{ id: "b1", text: "Built APIs\nfor\r\nmany   customers." }] },
      ],
    });
    const text = await textOf(await buildPdf(resume));
    expect(text).toContain("Line one. Line two. Line three.");
    expect(text).toContain("Built APIs for many customers.");
    expect(text).not.toContain("?");
  });

  it("does not throw on smart quotes, dashes and characters outside WinAnsi", async () => {
    const resume = makeResume({
      summary: "“Smart” quotes, an en dash – and an ellipsis… plus café, Привет and 日本語.",
    });
    const text = await textOf(await buildPdf(resume));
    expect(text).toContain('"Smart" quotes, an en dash - and an ellipsis... plus café');
  });
});
