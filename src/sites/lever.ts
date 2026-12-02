import { readJobPostingJsonLd } from "./jsonld";
import { firstReadable } from "./posting";
import { descriptionOf, textOf } from "./text";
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

function readSelectors(doc: Document): RawJob {
  return {
    title: textOf(doc, ".posting-headline h2"),
    company: companyOf(doc),
    location: textOf(doc, ".posting-categories .location"),
    description: descriptionOf(
      doc,
      ".posting-page .section-wrapper:not(.accent-section) .section.page-centered:not(.last-section-apply)",
    ),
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
  read: (doc, url) =>
    firstReadable("lever", leverAdapter.canonicalUrl(url), [
      readJobPostingJsonLd(doc),
      readSelectors(doc),
    ]),
};
