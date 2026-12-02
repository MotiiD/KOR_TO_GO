import { describe, expect, it } from "vitest";
import { linkedinAdapter } from "../../src/sites/linkedin";
import { loadPage } from "../helpers/pages";

describe("linkedin adapter", () => {
  it("reads the public job page", () => {
    const job = linkedinAdapter.read(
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
    const job = linkedinAdapter.read(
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
    const job = linkedinAdapter.read(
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
      ),
    ).toBeNull();
  });

  it("matches every job url form and rejects other paths", () => {
    const yes = [
      "https://www.linkedin.com/jobs/view/3900000001",
      "https://www.linkedin.com/jobs/view/3900000001/?trk=x",
      "https://www.linkedin.com/jobs/view/senior-dev-at-acme-3900000001",
      "https://www.linkedin.com/jobs/search/?currentJobId=3900000001",
      "https://www.linkedin.com/jobs/collections/recommended/?currentJobId=3900000001",
    ];
    const no = [
      "https://www.linkedin.com/jobs/search/",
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
});
