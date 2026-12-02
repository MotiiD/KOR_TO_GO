import { firstReadable } from "./posting";
import { descriptionOf, textOf } from "./text";
import type { RawJob, SiteAdapter } from "./types";

const VIEW_PATH = /^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/;
const LIST_PATH = /^\/jobs\/(?:search|collections)\//;

function jobId(url: URL): string | null {
  const view = VIEW_PATH.exec(url.pathname);
  if (view) return view[1] ?? null;
  if (LIST_PATH.test(url.pathname)) return url.searchParams.get("currentJobId");
  return null;
}

// The signed-in job pane, then the public page. The title tag ("Title | Company | LinkedIn") backs both up.
function readSelectors(doc: Document): RawJob {
  const [titleFromTag, companyFromTag] = doc.title.split(" | ");
  return {
    title:
      textOf(doc, ".job-details-jobs-unified-top-card__job-title, .top-card-layout__title") ||
      (titleFromTag ?? ""),
    company:
      textOf(doc, ".job-details-jobs-unified-top-card__company-name, .topcard__org-name-link") ||
      (companyFromTag ?? ""),
    location:
      textOf(doc, ".job-details-jobs-unified-top-card__primary-description-container")
        .split("·")[0]
        ?.trim() || textOf(doc, ".topcard__flavor--bullet"),
    description: descriptionOf(
      doc,
      "#job-details, .jobs-description__content, .show-more-less-html__markup",
    ),
  };
}

// Not JSON-LD: LinkedIn is a single-page app, so structured data left over from the first job would be stale.
export const linkedinAdapter: SiteAdapter = {
  site: "linkedin",
  matches: (url) =>
    url.protocol === "https:" && url.hostname === "www.linkedin.com" && jobId(url) !== null,
  canonicalUrl: (url) => `https://www.linkedin.com/jobs/view/${jobId(url) ?? ""}/`,
  read: (doc, url) =>
    firstReadable("linkedin", linkedinAdapter.canonicalUrl(url), [readSelectors(doc)]),
};
