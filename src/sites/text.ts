import type { Probe } from "../model";

const BLOCK_TAGS = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "UL",
  "OL",
  "SECTION",
  "ARTICLE",
  "TABLE",
  "TR",
]);

// Blocks inside a list item (<li><p>..</p></li>) stay on the bullet line.
function walk(node: Node, out: string[], inItem = false): void {
  if (node.nodeType === Node.TEXT_NODE) {
    out.push((node.textContent ?? "").replace(/\s+/g, " "));
    return;
  }
  if (!(node instanceof Element)) return;
  const tag = node.tagName.toUpperCase();
  if (tag === "SCRIPT" || tag === "STYLE") return;
  if (tag === "BR") {
    out.push("\n");
    return;
  }
  if (tag === "LI") out.push("\n- ");
  const gap = BLOCK_TAGS.has(tag) ? (inItem ? " " : "\n\n") : "";
  out.push(gap);
  node.childNodes.forEach((child) => {
    walk(child, out, inItem || tag === "LI");
  });
  out.push(gap);
}

// Plain text that keeps paragraph breaks and "- " bullets, which is what a screener reads.
export function htmlToText(element: Element): string {
  const out: string[] = [];
  walk(element, out);
  return out
    .join("")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.trim().replace(/ {2,}/g, " "))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// What one selector sees on the page, for the debug report: how many elements, how much text. Never the text.
export function probeOf(root: ParentNode, selector: string): Probe {
  const elements = [...root.querySelectorAll(selector)];
  const chars = elements.reduce((sum, element) => sum + element.textContent.trim().length, 0);
  return { name: selector, found: elements.length, chars };
}

export function textOf(root: ParentNode, selector: string): string {
  return root.querySelector(selector)?.textContent.trim() ?? "";
}

export function descriptionOf(root: ParentNode, selector: string): string {
  return [...root.querySelectorAll(selector)]
    .map(htmlToText)
    .filter((text) => text !== "")
    .join("\n\n");
}

// Job sites publish descriptions as an HTML string, sometimes escaped a second time.
export function htmlStringToText(html: string, doc: Document): string {
  const holder = doc.createElement("div");
  holder.innerHTML = html;
  if (/<\/?[a-z][^>]*>/i.test(holder.textContent)) {
    holder.innerHTML = holder.textContent;
  }
  return htmlToText(holder);
}
