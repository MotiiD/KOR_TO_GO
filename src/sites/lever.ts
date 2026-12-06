import { jsonLdProbe, readJobPostingJsonLd } from "./jsonld";
import { readPosting } from "./posting";
import { descriptionOf, probeOf, textOf } from "./text";
import type { RawJob, SiteAdapter } from "./types";

const JOB_PATH = /^\/([^/]+)\/([0-9a-f-]{36})(?:\/apply)?\/?$/i;

function companyOf(doc: Document): string {
  const logo = doc
    .querySelector(".main-header-logo img")
    ?.getAttribute("alt")
    ?.replace(/ logo$/i, "");
  // The page title reads "Company - Job title".
  return logo || (doc.title.split(" - ")[0] ?? "");
}

const TITLE = ".posting-headline h2";
const LOCATION = ".posting-categories .location";
const DESCRIPTION =
  ".posting-page .section-wrapper:not(.accent-section) .section.page-centered:not(.last-section-apply)";

function readSelectors(doc: Document): RawJob {
  return {
    title: textOf(doc, TITLE),
    company: companyOf(doc),
    location: textOf(doc, LOCATION),
    description: descriptionOf(doc, DESCRIPTION),
  };
}

export const leverAdapter: SiteAdapter = {
  site: "lever",
  matches: (url) =>
    url.protocol === "https:" && url.hostname === "jobs.lever.co" && JOB_PATH.test(url.pathname),
  canonicalUrl: (url) => {
    const match = JOB_PATH.exec(url.pathname);
    return `${url.origin}/${match?.[1] ?? ""}/${match?.[2] ?? ""}`;
  },
  read: (doc, url) => {
    const structured = readJobPostingJsonLd(doc);
    return readPosting(
      "lever",
      leverAdapter.canonicalUrl(url),
      [structured, readSelectors(doc)],
      [jsonLdProbe(structured), probeOf(doc, TITLE), probeOf(doc, DESCRIPTION)],
    );
  },
};
