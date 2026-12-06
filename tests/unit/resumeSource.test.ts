// @vitest-environment node
import { describe, expect, it } from "vitest";
import { IMPORT_MAX_CHARS } from "../../src/config";
import { buildDocx } from "../../src/docx";
import { buildPdf } from "../../src/pdf";
import { readResumeSource, ResumeSourceError } from "../../src/resumeSource";
import { makeResume } from "../helpers/factories";

const resume = makeResume();

function file(bytes: Uint8Array | string, name: string): File {
  return new File([typeof bytes === "string" ? bytes : new Uint8Array(bytes)], name);
}

async function failureOf(
  input: Parameters<typeof readResumeSource>[0],
): Promise<ResumeSourceError> {
  try {
    await readResumeSource(input);
  } catch (e) {
    if (e instanceof ResumeSourceError) return e;
    throw e;
  }
  throw new Error("expected readResumeSource to fail");
}

describe("readResumeSource", () => {
  it("reads the text of a PDF made by the project", async () => {
    const text = await readResumeSource({
      kind: "file",
      file: file(await buildPdf(resume), "resume.pdf"),
    });
    expect(text).toContain("Alex Rivera");
    expect(text).toContain("Northwind Logistics");
    expect(text).toContain("Mentored 3 junior developers");
  });

  it("reads the text of a DOCX made by the project", async () => {
    const text = await readResumeSource({
      kind: "file",
      file: file(await buildDocx(resume), "resume.DOCX"),
    });
    expect(text).toContain("Alex Rivera");
    expect(text).toContain("Brightside Software");
    expect(text).toContain("Built REST APIs in Node.js and TypeScript");
  });

  it("passes a .txt file and pasted text through, trimmed and with plain line ends", async () => {
    expect(
      await readResumeSource({ kind: "file", file: file("  Alex\r\nRivera \n", "cv.txt") }),
    ).toBe("Alex\nRivera");
    expect(await readResumeSource({ kind: "text", text: "\n\nAlex Rivera\n" })).toBe("Alex Rivera");
  });

  it("says a PDF with no text has none", async () => {
    const { PDFDocument } = await import("pdf-lib");
    const blank = await PDFDocument.create();
    blank.addPage();
    const error = await failureOf({
      kind: "file",
      file: file(await blank.save(), "scan.pdf"),
    });
    expect(error.message).toBe("This file has no text. Paste the text instead.");
    expect((await failureOf({ kind: "text", text: "   \n " })).message).toBe(error.message);
  });

  it("refuses a file type it cannot read, and a file that is not what its name says", async () => {
    expect((await failureOf({ kind: "file", file: file("x", "resume.pages") })).message).toBe(
      "Use a PDF, a DOCX or a .txt file, or paste the text.",
    );
    expect((await failureOf({ kind: "file", file: file("not a pdf", "resume.pdf") })).message).toBe(
      "Couldn't read this file. Paste the text instead.",
    );
    expect(
      (await failureOf({ kind: "file", file: file("not a docx", "resume.docx") })).message,
    ).toBe("Couldn't read this file. Paste the text instead.");
  });

  it("refuses text over the limit, with its size, instead of cutting it", async () => {
    const error = await failureOf({ kind: "text", text: "a".repeat(IMPORT_MAX_CHARS + 1) });
    expect(error.message).toBe(
      `This is ${IMPORT_MAX_CHARS + 1} characters and the limit is ${IMPORT_MAX_CHARS}. Paste a shorter version.`,
    );
    await expect(
      readResumeSource({ kind: "text", text: "a".repeat(IMPORT_MAX_CHARS) }),
    ).resolves.toHaveLength(IMPORT_MAX_CHARS);
  });
});
