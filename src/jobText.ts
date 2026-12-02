import type { JobPosting } from "./model";

export function jobToText(job: JobPosting): string {
  return `Title: ${job.title}\nCompany: ${job.company}\nLocation: ${job.location}\n\n${job.description}`;
}
