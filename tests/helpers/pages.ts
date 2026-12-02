import { readFileSync } from "node:fs";
import path from "node:path";

export function loadPage(name: string): Document {
  const html = readFileSync(path.resolve("tests", "fixtures", "pages", name), "utf8");
  return new DOMParser().parseFromString(html, "text/html");
}

export function pageHtml(name: string): string {
  return readFileSync(path.resolve("tests", "fixtures", "pages", name), "utf8");
}
