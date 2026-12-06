import { jsonLdProbe, readJobPostingJsonLd } from "./jsonld";
import { readPosting } from "./posting";
import { htmlToText, probeOf } from "./text";
import type { RawJob, SiteAdapter } from "./types";

// Tracking parameters change between visits to the same job. Anything else, such as ?job=123 or ?gh_jid=123, names the job.
const TRACKING =
  /^(utm_.*|gh_src|ref|referrer|source|fbclid|gclid|lever-source|lever-origin|trk|mc_[a-z]+|_hs[a-z]+)$/i;

// A page without structured data is only a job when its text talks like one. Everyday words
// (apply, benefits, salary, you will) are left out on purpose: blog posts and documentation use them too.
const JOB_WORDS = [
  /\bresponsibilit/i,
  /\brequirements\b/i,
  /\bqualifications\b/i,
  /\b\d+\+? years of experience\b/i,
  /\bwe are (?:looking for|hiring)\b/i,
  /\bwhat you(?:'|\u2019)ll do\b/i,
  /\babout the (?:role|job|position)\b/i,
  /\b(?:full|part)[- ]time\b/i,
  /\bjob description\b/i,
  /\bapply (?:now|for this)\b/i,
];
const MIN_JOB_WORDS = 3;

const CONTENT = 'main, article, [role="main"]';
const NOISE = "nav, header, footer, aside, form, script, style, noscript";

function metaContent(doc: Document, key: string): string {
  const meta = doc.querySelector(`meta[property="${key}"], meta[name="${key}"]`);
  return meta?.getAttribute("content")?.trim() ?? "";
}

// careers.acme-example.com -> Acme Example
function companyFromHost(host: string): string {
  const parts = host.replace(/^www\./, "").split(".");
  const name = parts.length > 2 ? parts[parts.length - 2] : parts[0];
  return (name ?? "").replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// The article or main element when there is one; otherwise the body without its menus and footers.
function contentElement(doc: Document): Element {
  const found = doc.querySelector(CONTENT);
  if (found) return found;
  const body = doc.body.cloneNode(true);
  if (body instanceof Element) {
    body.querySelectorAll(NOISE).forEach((element) => {
      element.remove();
    });
    return body;
  }
  return doc.body;
}

function jobWordsIn(text: string): number {
  return JOB_WORDS.filter((word) => word.test(text)).length;
}

function readPage(doc: Document, url: URL): RawJob {
  const location = doc.querySelector('[class*="location" i], [data-location]');
  return {
    title:
      doc.querySelector("h1")?.textContent.trim() ||
      metaContent(doc, "og:title") ||
      doc.title.split(/ [|\u2013-] /)[0]?.trim() ||
      "",
    company: metaContent(doc, "og:site_name") || companyFromHost(url.hostname),
    location: (location?.textContent.trim() ?? "").slice(0, 80),
    description: htmlToText(contentElement(doc)),
  };
}

export const genericAdapter: SiteAdapter = {
  site: "generic",
  matches: (url) => url.protocol === "https:",
  canonicalUrl: (url) => {
    const kept = [...url.searchParams.entries()]
      .filter(([key]) => !TRACKING.test(key))
      .sort(([a], [b]) => a.localeCompare(b));
    const query = new URLSearchParams(kept).toString();
    return `${url.origin}${url.pathname.replace(/\/$/, "")}${query ? `?${query}` : ""}`;
  },
  read: (doc, url) => {
    const structured = readJobPostingJsonLd(doc);
    const page = readPage(doc, url);
    const words = jobWordsIn(page.description);
    const attempt = readPosting(
      "generic",
      genericAdapter.canonicalUrl(url),
      [structured, words >= MIN_JOB_WORDS ? page : null],
      [
        jsonLdProbe(structured),
        probeOf(doc, "h1"),
        probeOf(doc, 'meta[property="og:title"]'),
        probeOf(doc, 'meta[property="og:site_name"]'),
        probeOf(doc, CONTENT),
        { name: "job words", found: words, chars: page.description.length },
      ],
    );
    // Nothing that reads like a job is not "the job didn't load": there may be no job here at all.
    return attempt.outcome === "empty" ? { ...attempt, outcome: "not-a-job" } : attempt;
  },
};
