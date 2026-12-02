import { MIN_DESCRIPTION_CHARS } from "../config";
import type { JobPosting } from "../model";
import type { RawJob, Site } from "./types";

// A page that gave no title, no company or a stub description counts as unreadable.
function toJobPosting(site: Site, url: string, raw: RawJob): JobPosting | null {
  const title = raw.title.trim();
  const company = raw.company.trim();
  const description = raw.description.trim();
  if (title === "" || company === "" || description.length < MIN_DESCRIPTION_CHARS) return null;
  return { url, site, title, company, location: raw.location.trim(), description };
}

// Candidates come in order of trust, for example structured data before selectors.
export function firstReadable(
  site: Site,
  url: string,
  candidates: (RawJob | null)[],
): JobPosting | null {
  for (const raw of candidates) {
    const job = raw && toJobPosting(site, url, raw);
    if (job) return job;
  }
  return null;
}
