import type { JobPosting, Probe } from "../model";

export type Site = Exclude<JobPosting["site"], "pasted">;

// What one try at reading a page found: the job, or why there is none, plus what each probe saw.
export type ReadAttempt =
  | { outcome: "read"; job: JobPosting; title: string; probes: Probe[] }
  // title is the title found when the description was too short, for the message.
  | { outcome: "empty" | "too-short" | "not-a-job"; job: null; title: string; probes: Probe[] };
export interface SiteAdapter {
  site: Site;
  matches(url: URL): boolean;
  // The key for history: the same job always gives the same string.
  canonicalUrl(url: URL): string;
  read(doc: Document, url: URL): ReadAttempt;
}

export interface RawJob {
  title: string;
  company: string;
  location: string;
  description: string;
}
