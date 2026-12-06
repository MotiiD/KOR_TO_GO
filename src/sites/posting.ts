import { MIN_DESCRIPTION_CHARS } from "../config";
import type { JobPosting, Probe } from "../model";
import type { RawJob, ReadAttempt, Site } from "./types";

// A page that gave no title, no company or a stub description counts as unreadable.
function toJobPosting(site: Site, url: string, raw: RawJob): JobPosting | null {
  const title = raw.title.trim();
  const company = raw.company.trim();
  const description = raw.description.trim();
  if (title === "" || company === "" || description.length < MIN_DESCRIPTION_CHARS) return null;
  return { url, site, title, company, location: raw.location.trim(), description };
}

// A title, a company and some description, but not enough of it.
function tooShortTitle(raw: RawJob): string | null {
  const title = raw.title.trim();
  return title !== "" && raw.company.trim() !== "" && raw.description.trim() !== "" ? title : null;
}

// Candidates come in order of trust, for example structured data before selectors.
export function readPosting(
  site: Site,
  url: string,
  candidates: (RawJob | null)[],
  probes: Probe[],
): ReadAttempt {
  for (const raw of candidates) {
    const job = raw && toJobPosting(site, url, raw);
    if (job) return { job, outcome: "read", title: job.title, probes };
  }
  const short = candidates.map((raw) => raw && tooShortTitle(raw)).find((title) => title);
  return short
    ? { job: null, outcome: "too-short", title: short, probes }
    : { job: null, outcome: "empty", title: "", probes };
}
