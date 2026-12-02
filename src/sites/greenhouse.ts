import { firstReadable } from "./posting";
import { descriptionOf, textOf } from "./text";
import { readJobPostingJsonLd } from "./jsonld";
import type { RawJob, SiteAdapter } from "./types";

const HOSTS = ["boards.greenhouse.io", "job-boards.greenhouse.io"];
const JOB_PATH = /^\/[^/]+\/jobs\/\d+\/?$/;

function companyOf(doc: Document, url: URL): string {
  // The board's logo is the only place the new layout names the company; the legacy one has .company-name.
  const logo = doc
    .querySelector('img[alt$=" Logo"]')
    ?.getAttribute("alt")
    ?.replace(/ Logo$/, "");
  if (logo) return logo;
  const legacy = textOf(doc, ".company-name").replace(/^at\s+/i, "");
  if (legacy) return legacy;
  const slug = url.pathname.split("/")[1] ?? "";
  return slug.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function readSelectors(doc: Document, url: URL): RawJob {
  return {
    title: textOf(doc, ".job__title h1, h1.app-title"),
    company: companyOf(doc, url),
    location: textOf(doc, ".job__location, .location"),
    description: descriptionOf(doc, ".job__description, #content"),
  };
}

export const greenhouseAdapter: SiteAdapter = {
  site: "greenhouse",
  matches: (url) =>
    url.protocol === "https:" && HOSTS.includes(url.hostname) && JOB_PATH.test(url.pathname),
  canonicalUrl: (url) => `${url.origin}${url.pathname.replace(/\/$/, "")}`,
  read: (doc, url) =>
    firstReadable("greenhouse", greenhouseAdapter.canonicalUrl(url), [
      readJobPostingJsonLd(doc),
      readSelectors(doc, url),
    ]),
};
