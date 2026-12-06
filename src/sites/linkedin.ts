import { readPosting } from "./posting";
import { descriptionOf, htmlToText, probeOf, textOf } from "./text";
import type { RawJob, SiteAdapter } from "./types";

const VIEW_PATH = /^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/;

// The signed-in layouts rename their classes now and then, so each field has several selectors, newest first.
const TITLE = [
  ".job-details-jobs-unified-top-card__job-title",
  ".jobs-unified-top-card__job-title",
  ".top-card-layout__title",
  ".job-details-jobs-unified-top-card__container--two-pane h1",
];
const COMPANY = [
  ".job-details-jobs-unified-top-card__company-name",
  ".jobs-unified-top-card__company-name",
  ".topcard__org-name-link",
  ".job-details-jobs-unified-top-card__container--two-pane a[href*='/company/']",
];
const PRIMARY = [
  ".job-details-jobs-unified-top-card__primary-description-container",
  ".jobs-unified-top-card__primary-description",
];
const LOCATION = [".topcard__flavor--bullet"];
const DESCRIPTION = [
  "#job-details",
  ".jobs-description__content",
  ".jobs-description-content__text",
  ".show-more-less-html__markup",
];
// Only inside the job pane: the job cards in the list carry this attribute for other jobs.
const PANE_ID = ".jobs-search__job-details--container [data-job-id], .jobs-details [data-job-id]";

function jobId(url: URL): string | null {
  const view = VIEW_PATH.exec(url.pathname);
  if (view) return view[1] ?? null;
  if (url.pathname.startsWith("/jobs/")) return url.searchParams.get("currentJobId");
  return null;
}

// The newest layouts have no stable id on the description, but the text under "About the job" is always there.
function aboutTheJob(doc: Document): Element | null {
  const headings = [...doc.querySelectorAll("h2, h3")];
  const heading = headings.find((h) => h.textContent.trim().toLowerCase() === "about the job");
  return heading?.parentElement ?? null;
}

function readSelectors(doc: Document, about: Element | null): RawJob {
  // The title tag ("Title | Company | LinkedIn") backs up the card.
  const [titleFromTag, companyFromTag] = doc.title.split(" | ");
  return {
    title: textOf(doc, TITLE.join(", ")) || (titleFromTag ?? ""),
    company: textOf(doc, COMPANY.join(", ")) || (companyFromTag ?? ""),
    location:
      textOf(doc, PRIMARY.join(", ")).split("·")[0]?.trim() || textOf(doc, LOCATION.join(", ")),
    description: descriptionOf(doc, DESCRIPTION.join(", ")) || (about ? htmlToText(about) : ""),
  };
}

// Not JSON-LD: LinkedIn is a single-page app, so structured data left over from the first job would be stale.
export const linkedinAdapter: SiteAdapter = {
  site: "linkedin",
  matches: (url) =>
    url.protocol === "https:" && url.hostname === "www.linkedin.com" && jobId(url) !== null,
  canonicalUrl: (url) => `https://www.linkedin.com/jobs/view/${jobId(url) ?? ""}/`,
  read: (doc, url) => {
    const about = aboutTheJob(doc);
    const probes = [...TITLE, ...COMPANY, ...PRIMARY, ...LOCATION, ...DESCRIPTION, PANE_ID].map(
      (selector) => probeOf(doc, selector),
    );
    probes.push({
      name: "heading About the job",
      found: about ? 1 : 0,
      chars: about?.textContent.trim().length ?? 0,
    });

    // After the URL changes LinkedIn keeps the old job in the pane for a moment; reading it would tailor the wrong job.
    // The attribute may hold the bare id or a urn ending in it.
    const paneId = /(\d+)$/.exec(
      doc.querySelector(PANE_ID)?.getAttribute("data-job-id") ?? "",
    )?.[1];
    if (paneId && paneId !== jobId(url)) {
      return { job: null, outcome: "empty", title: "", probes };
    }
    return readPosting(
      "linkedin",
      linkedinAdapter.canonicalUrl(url),
      [readSelectors(doc, about)],
      probes,
    );
  },
};
