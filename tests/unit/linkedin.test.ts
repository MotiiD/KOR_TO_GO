import { describe, expect, it } from "vitest";
import { linkedinAdapter } from "../../src/sites/linkedin";
import { loadPage } from "../helpers/pages";

describe("linkedin adapter", () => {
  it("reads the public job page", () => {
    const { job } = linkedinAdapter.read(
      loadPage("linkedin-job-view.html"),
      new URL("https://www.linkedin.com/jobs/view/backend-developer-at-harborline-3900000003"),
    );
    expect(job).toMatchObject({
      url: "https://www.linkedin.com/jobs/view/3900000003/",
      site: "linkedin",
      title: "Backend Developer",
      company: "Harborline Software",
      location: "Berlin, Berlin, Germany",
    });
    expect(job?.description).toContain("About the job\n\nHarborline Software builds booking tools");
    expect(job?.description).toContain(
      "- Design and build REST APIs in Node.js and TypeScript\n- Own PostgreSQL",
    );
  });

  it("reads the signed-in job pane of a search page", () => {
    const { job } = linkedinAdapter.read(
      loadPage("linkedin-job-search.html"),
      new URL("https://www.linkedin.com/jobs/search/?currentJobId=3900000001&keywords=data"),
    );
    expect(job).toMatchObject({
      url: "https://www.linkedin.com/jobs/view/3900000001/",
      title: "Data Engineer",
      company: "Tessera Health",
      location: "Tel Aviv, Israel",
    });
    expect(job?.description).toContain(
      "- Build Python and SQL pipelines that load clinical data\n- Model",
    );
  });

  it("takes the title and company from the page title when the card is missing", () => {
    const doc = loadPage("linkedin-job-search.html");
    doc.querySelector(".jobs-search__job-details--container > div")?.remove();
    const { job } = linkedinAdapter.read(
      doc,
      new URL("https://www.linkedin.com/jobs/collections/recommended/?currentJobId=3900000001"),
    );
    expect(job).toMatchObject({ title: "Data Engineer", company: "Tessera Health", location: "" });
  });

  it("returns null for a page it cannot read", () => {
    expect(
      linkedinAdapter.read(
        loadPage("broken-job.html"),
        new URL("https://www.linkedin.com/jobs/view/3900000001/"),
      ).job,
    ).toBeNull();
  });

  it("matches every job url form and rejects other paths", () => {
    const yes = [
      "https://www.linkedin.com/jobs/view/3900000001",
      "https://www.linkedin.com/jobs/view/3900000001/?trk=x",
      "https://www.linkedin.com/jobs/view/senior-dev-at-acme-3900000001",
      "https://www.linkedin.com/jobs/search/?currentJobId=3900000001",
      "https://www.linkedin.com/jobs/collections/recommended/?currentJobId=3900000001",
      "https://www.linkedin.com/jobs/search-results/?currentJobId=3900000001&origin=JOB_SEARCH_PAGE",
      "https://www.linkedin.com/jobs/tracking/?currentJobId=3900000001",
    ];
    const no = [
      "https://www.linkedin.com/jobs/search/",
      "https://www.linkedin.com/jobs/search-results/",
      "https://www.linkedin.com/jobs/",
      "https://www.linkedin.com/feed/",
      "https://www.linkedin.com/in/someone/",
      "https://example.com/jobs/view/3900000001",
    ];
    for (const url of yes) expect(linkedinAdapter.matches(new URL(url))).toBe(true);
    for (const url of no) expect(linkedinAdapter.matches(new URL(url))).toBe(false);
  });

  it("gives the same canonical url for the view and search forms", () => {
    const view = linkedinAdapter.canonicalUrl(
      new URL("https://www.linkedin.com/jobs/view/senior-dev-at-acme-3900000001?trk=x"),
    );
    const search = linkedinAdapter.canonicalUrl(
      new URL("https://www.linkedin.com/jobs/search/?currentJobId=3900000001"),
    );
    expect(view).toBe("https://www.linkedin.com/jobs/view/3900000001/");
    expect(search).toBe(view);
  });

  const RESULTS_URL = new URL(
    "https://www.linkedin.com/jobs/search-results/?currentJobId=3900000005&origin=JOB_SEARCH_PAGE",
  );

  it("reads the newer layout through the fallback selectors and the About the job heading", () => {
    const attempt = linkedinAdapter.read(loadPage("linkedin-job-search-results.html"), RESULTS_URL);
    expect(attempt.outcome).toBe("read");
    expect(attempt.job).toMatchObject({
      url: "https://www.linkedin.com/jobs/view/3900000005/",
      title: "Platform Engineer",
      company: "Zenith Cloud",
      location: "Lisbon, Portugal",
    });
    expect(attempt.job?.description).toContain("- Operate Kubernetes clusters");
  });

  it("reports what each probe saw, as counts and lengths only", () => {
    const { probes } = linkedinAdapter.read(
      loadPage("linkedin-job-search-results.html"),
      RESULTS_URL,
    );
    const byName = Object.fromEntries(probes.map((p) => [p.name, p]));
    expect(byName["#job-details"]).toEqual({ name: "#job-details", found: 0, chars: 0 });
    expect(byName[".job-details-jobs-unified-top-card__container--two-pane h1"]).toMatchObject({
      found: 1,
      chars: "Platform Engineer".length,
    });
    expect(byName["heading About the job"]?.found).toBe(1);
    expect(JSON.stringify(probes)).not.toContain("Zenith");
  });

  it("says too-short when the card is there but the description is a stub", () => {
    const doc = loadPage("linkedin-job-search-results.html");
    const box = doc.querySelector(".jobs-box__html-content");
    if (box) box.innerHTML = "<h2>About the job</h2><p>Hiring.</p>";
    const attempt = linkedinAdapter.read(doc, RESULTS_URL);
    expect(attempt).toMatchObject({ job: null, outcome: "too-short", title: "Platform Engineer" });
  });

  it("says empty when the pane has not been drawn yet", () => {
    const doc = loadPage("linkedin-job-search-results.html");
    doc.querySelector(".jobs-search__job-details--container")?.replaceChildren();
    doc.title = "LinkedIn";
    expect(linkedinAdapter.read(doc, RESULTS_URL)).toMatchObject({ job: null, outcome: "empty" });
  });

  it("does not read a pane that still shows the previous job", () => {
    const stale = (id: string) => {
      const doc = loadPage("linkedin-job-search-results.html");
      const marker = doc.createElement("div");
      marker.setAttribute("data-job-id", id);
      doc.querySelector(".jobs-search__job-details--container")?.append(marker);
      return linkedinAdapter.read(doc, RESULTS_URL);
    };
    expect(stale("3900000004")).toMatchObject({ job: null, outcome: "empty" });
    expect(stale("urn:li:jobPosting:3900000004")).toMatchObject({ job: null, outcome: "empty" });
    expect(stale("3900000005").outcome).toBe("read");
    expect(stale("urn:li:jobPosting:3900000005").outcome).toBe("read");
  });

  it("ignores the ids on the job cards in the list", () => {
    expect(
      linkedinAdapter.read(loadPage("linkedin-job-search-results.html"), RESULTS_URL).outcome,
    ).toBe("read");
  });
});
