// @vitest-environment node
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { extractText, getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { buildPdf } from "../../src/pdf";
import { makeFullResume, makeResume } from "../helpers/factories";

async function textOf(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/\s+/g, " ");
}

describe("buildPdf", () => {
  it("makes one A4 page in Helvetica for the fixture resume (bold only for names and headings)", async () => {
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
    expect([...fonts].sort()).toEqual(["/Helvetica", "/Helvetica-Bold"]);
  });

  it("starts with the PDF header", async () => {
    const bytes = await buildPdf(makeResume());
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
  });

  it("keeps a long entry title intact when it wraps", async () => {
    const [first] = makeResume().experience;
    if (!first) throw new Error("fixture has no experience");
    const title =
      "Senior Staff Principal Backend Platform Engineer for Payments Infrastructure and Reliability "
        .repeat(2)
        .trim();
    const doc = await PDFDocument.load(
      await buildPdf(makeResume({ experience: [{ ...first, title }] })),
    );
    expect(doc.getPageCount()).toBe(1);
    const text = await textOf(await buildPdf(makeResume({ experience: [{ ...first, title }] })));
    expect(text).toContain(`${title} - Northwind Logistics | 2021-03-Present`);
  });

  it("centers the name and the section headings, with the body on the left margin", async () => {
    const bytes = await buildPdf(makeResume());
    const page = await (await getDocumentProxy(new Uint8Array(bytes))).getPage(1);
    const { items } = await page.getTextContent();
    const find = (text: string) => {
      const item = items.find((i) => "str" in i && i.str === text);
      if (!item || !("transform" in item)) throw new Error(`no text item "${text}"`);
      const left: unknown = item.transform[4];
      if (typeof left !== "number") throw new Error("no x position");
      return { left, width: item.width };
    };
    const pageWidth = 595.28;
    for (const text of ["Alex Rivera", "SUMMARY", "EXPERIENCE"]) {
      const { left, width } = find(text);
      expect(left + width / 2).toBeCloseTo(pageWidth / 2, 0);
    }
    expect(find("Senior Backend Developer").left).toBeCloseTo(38, 0);
  });

  it("adds pages for a long resume", async () => {
    const [first] = makeResume().experience;
    if (!first) throw new Error("fixture has no experience");
    const bullets = Array.from({ length: 120 }, (_, i) => ({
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
    expect(text.indexOf("SUMMARY")).toBeLessThan(text.indexOf("SKILLS"));
    expect(text.indexOf("SKILLS")).toBeLessThan(text.indexOf("EXPERIENCE"));
    expect(text.indexOf("EXPERIENCE")).toBeLessThan(text.indexOf("EDUCATION"));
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

describe("buildPdf with the newer sections", () => {
  it("has each section's heading and entries as selectable text", async () => {
    const text = await textOf(await buildPdf(makeFullResume()));
    for (const heading of ["PROJECTS", "CERTIFICATIONS", "LANGUAGES"]) {
      expect(text).toContain(heading);
    }
    expect(text).toContain("Route Planner - https://github.com/alex-rivera-example/route-planner");
    expect(text).toContain(
      "Open source delivery route planner in TypeScript with 150 GitHub stars.",
    );
    expect(text).toContain("AWS Certified Developer - Associate - Amazon Web Services | 2023");
    expect(text).toContain("English (Fluent), Portuguese (Native), Spanish");
  });

  it("still fits the full resume on one page", async () => {
    const doc = await PDFDocument.load(await buildPdf(makeFullResume()));
    expect(doc.getPageCount()).toBe(1);
  });
});
