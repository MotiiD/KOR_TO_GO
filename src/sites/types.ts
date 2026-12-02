import type { JobPosting } from "../model";

export type Site = Exclude<JobPosting["site"], "pasted">;

export interface SiteAdapter {
  site: Site;
  matches(url: URL): boolean;
  // The key for history: the same job always gives the same string.
  canonicalUrl(url: URL): string;
  read(doc: Document, url: URL): JobPosting | null;
}

export interface RawJob {
  title: string;
  company: string;
  location: string;
  description: string;
}
