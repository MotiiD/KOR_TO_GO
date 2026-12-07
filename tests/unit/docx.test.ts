// @vitest-environment node
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildDocx } from "../../src/docx";
import { buildResumeFile } from "../../src/resumeFile";
import { makeFullResume, makeResume } from "../helpers/factories";

async function documentXml(bytes: Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const file = zip.file("word/document.xml");
  if (!file) throw new Error("word/document.xml is missing");
  return file.async("string");
}

function plainText(xml: string): string {
  return xml
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&");
}

describe("buildDocx", () => {
  it("makes a zip with the Word document inside", async () => {
    const bytes = await buildDocx(makeResume());
    expect(new TextDecoder().decode(bytes.slice(0, 2))).toBe("PK");
    const zip = await JSZip.loadAsync(bytes);
    expect(zip.file("[Content_Types].xml")).not.toBeNull();
    expect(zip.file("word/document.xml")).not.toBeNull();
  });

  it("contains every section as text, in order", async () => {
    const resume = makeResume();
    const text = plainText(await documentXml(await buildDocx(resume)));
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

  it("writes bullets as real list items", async () => {
    const xml = await documentXml(await buildDocx(makeResume()));
    const items = xml.match(/<w:numPr>/g) ?? [];
    expect(items).toHaveLength(5);
  });

  it("escapes characters that are special in XML", async () => {
    const xml = await documentXml(
      await buildDocx(makeResume({ summary: "R&D <lead> with \u201csmart\u201d quotes" })),
    );
    expect(xml).toContain("R&amp;D &lt;lead&gt; with \u201csmart\u201d quotes");
  });
});

describe("buildResumeFile", () => {
  it("builds a DOCX with the right name and type", async () => {
    const file = await buildResumeFile(makeResume(), "Backend Developer", "docx");
    expect(file.fileName).toBe("Alex_R_Backend_Developer.docx");
    expect(file.mimeType).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(new TextDecoder().decode(file.bytes.slice(0, 2))).toBe("PK");
  });

  it("builds a PDF with the right name and type", async () => {
    const file = await buildResumeFile(makeResume(), "Backend Developer", "pdf");
    expect(file.fileName).toBe("Alex_R_Backend_Developer.pdf");
    expect(file.mimeType).toBe("application/pdf");
    expect(new TextDecoder().decode(file.bytes.slice(0, 5))).toBe("%PDF-");
  });
});

describe("buildDocx with the newer sections", () => {
  it("has each section's heading and entries, and real list bullets for project bullets", async () => {
    const resume = makeFullResume();
    const xml = await documentXml(await buildDocx(resume));
    const text = plainText(xml);
    for (const heading of ["PROJECTS", "CERTIFICATIONS", "LANGUAGES"]) {
      expect(text).toContain(heading);
    }
    expect(text).toContain("Route Planner");
    expect(text).toContain("https://github.com/alex-rivera-example/route-planner");
    for (const bullet of resume.projects.flatMap((p) => p.bullets)) {
      expect(text).toContain(bullet.text);
    }
    expect(text).toContain("AWS Certified Developer - Associate");
    expect(text).toContain("Amazon Web Services");
    expect(text).toContain("English (Fluent), Portuguese (Native), Spanish");
    const listItems = xml.match(/<w:numPr>/g) ?? [];
    const bulletCount = [...resume.experience, ...resume.projects].flatMap((e) => e.bullets).length;
    expect(listItems.length).toBe(bulletCount);
  });
});
