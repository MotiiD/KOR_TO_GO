import type { ReadFailureCode } from "./messages";

// What the panel says when a page could not be read. Each code names its own cause.
export function failureReason(code: ReadFailureCode, title = ""): string {
  switch (code) {
    case "empty":
      return "The job didn't finish loading. Wait a moment and read again, or paste the job text.";
    case "too-short":
      return `Found "${title}", but the description is too short to use. Paste the job text instead.`;
    case "not-a-job":
      return "This page doesn't look like a job posting. Paste the job text instead.";
    case "missing":
      return "Couldn't reach this page. Reload it, or paste the job text.";
  }
}
