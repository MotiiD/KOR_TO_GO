import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { IMPORT_MAX_CHARS } from "./config";

export type ResumeInput = { kind: "file"; file: File } | { kind: "text"; text: string };

// A message the user can act on, shown as it is.
export class ResumeSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResumeSourceError";
  }
}

const NO_TEXT = "This file has no text. Paste the text instead.";
const UNSUPPORTED = "Use a PDF, a DOCX or a .txt file, or paste the text.";

async function fileText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) {
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    return (await extractText(pdf, { mergePages: true })).text;
  }
  if (name.endsWith(".docx")) {
    const bytes = await file.arrayBuffer();
    // The browser build of mammoth reads arrayBuffer and the Node build, which the unit tests run on, reads buffer.
    const input = { arrayBuffer: bytes, buffer: bytes };
    return (await mammoth.extractRawText(input)).value;
  }
  if (name.endsWith(".txt") || name.endsWith(".md")) return file.text();
  throw new ResumeSourceError(UNSUPPORTED);
}

// Turns a file or pasted text into plain text for the import call. Too long is refused, not cut, so nothing is lost silently.
export async function readResumeSource(input: ResumeInput): Promise<string> {
  let text: string;
  if (input.kind === "text") {
    text = input.text;
  } else {
    try {
      text = await fileText(input.file);
    } catch (e) {
      if (e instanceof ResumeSourceError) throw e;
      throw new ResumeSourceError("Couldn't read this file. Paste the text instead.");
    }
  }
  const trimmed = text.replace(/\r\n/g, "\n").trim();
  if (trimmed === "") throw new ResumeSourceError(NO_TEXT);
  if (trimmed.length > IMPORT_MAX_CHARS) {
    throw new ResumeSourceError(
      `This is ${trimmed.length} characters and the limit is ${IMPORT_MAX_CHARS}. Paste a shorter version.`,
    );
  }
  return trimmed;
}
