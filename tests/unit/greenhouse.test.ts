import { describe, expect, it } from "vitest";
import { greenhouseAdapter } from "../../src/sites/greenhouse";
import { loadPage } from "../helpers/pages";

const JOB_URL = new URL("https://job-boards.greenhouse.io/fjordanalytics/jobs/4100000001?gh_src=x");

describe("greenhouse adapter", () => {
  it("reads title, company, location and a structured description from JSON-LD", () => {
    const { job } = greenhouseAdapter.read(loadPage("greenhouse-job.html"), JOB_URL);
    expect(job).toMatchObject({
      url: "https://job-boards.greenhouse.io/fjordanalytics/jobs/4100000001",
      site: "greenhouse",
      title: "Backend Developer",
      company: "Fjord Analytics",
      location: "Berlin, Germany",
    });
    expect(job?.description).toContain(
      "for energy traders.\n\nWhat you will do\n\n- Build and run",
    );
    expect(job?.description).toContain(
      "- Build and run REST APIs in TypeScript and Node.js\n- Own PostgreSQL schemas and write migrations\n- Ship with Docker",
    );
    expect(job?.description).not.toContain("<");
  });

  it("falls back to selectors when there is no JSON-LD", () => {
    const { job } = greenhouseAdapter.read(
      loadPage("greenhouse-no-jsonld.html"),
      new URL("https://job-boards.greenhouse.io/orbitfreight/jobs/4100000002"),
    );
    expect(job).toMatchObject({
      title: "Platform Engineer",
      company: "Orbit Freight",
      location: "Lisbon, Portugal",
    });
    expect(job?.description).toContain("- Run Kubernetes clusters and the CI pipeline\n- Improve");
  });

  it("reads the legacy board layout", () => {
    const { job } = greenhouseAdapter.read(
      loadPage("greenhouse-legacy-job.html"),
      new URL("https://boards.greenhouse.io/olivegrove/jobs/4100000003"),
    );
    expect(job).toMatchObject({
      title: "Data Engineer",
      company: "Olive Grove Labs",
      location: "Tel Aviv, Israel",
    });
  });

  it("returns null for a page it cannot read", () => {
    expect(greenhouseAdapter.read(loadPage("broken-job.html"), JOB_URL).job).toBeNull();
  });

  it("matches job pages on both hosts and nothing else", () => {
    const yes = [
      "https://boards.greenhouse.io/acme/jobs/123",
      "https://job-boards.greenhouse.io/acme/jobs/123/",
      "https://job-boards.greenhouse.io/acme/jobs/123?gh_src=abc",
    ];
    const no = [
      "https://job-boards.greenhouse.io/acme",
      "https://job-boards.greenhouse.io/acme/jobs",
      "https://job-boards.greenhouse.io/acme/jobs/abc",
      "https://example.com/acme/jobs/123",
      "http://boards.greenhouse.io/acme/jobs/123",
    ];
    for (const url of yes) expect(greenhouseAdapter.matches(new URL(url))).toBe(true);
    for (const url of no) expect(greenhouseAdapter.matches(new URL(url))).toBe(false);
  });

  it("builds the canonical url without query or trailing slash", () => {
    expect(
      greenhouseAdapter.canonicalUrl(
        new URL("https://boards.greenhouse.io/acme/jobs/123/?gh_src=a"),
      ),
    ).toBe("https://boards.greenhouse.io/acme/jobs/123");
  });
});
