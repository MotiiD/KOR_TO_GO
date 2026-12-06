import { describe, expect, it } from "vitest";
import { genericAdapter } from "../../src/sites/generic";
import { adapterFor } from "../../src/sites";
import { loadPage } from "../helpers/pages";

const URL_ = new URL("https://careers.brightway-example.com/jobs/backend-developer?utm_source=x");

describe("generic adapter", () => {
  it("reads a JobPosting JSON-LD block first", () => {
    const attempt = genericAdapter.read(
      loadPage("generic-jsonld-job.html"),
      new URL("https://northgate-example.com/careers/data-analyst"),
    );
    expect(attempt.outcome).toBe("read");
    expect(attempt.job).toMatchObject({
      site: "generic",
      url: "https://northgate-example.com/careers/data-analyst",
      title: "Data Analyst",
      company: "Northgate Retail",
      location: "Warsaw, Poland",
    });
    expect(attempt.job?.description).toContain("- Write SQL against the sales warehouse");
    expect(attempt.probes[0]).toMatchObject({ name: "json-ld JobPosting", found: 1 });
  });

  it("falls back to the h1, og:site_name and the main element, without the menu and footer", () => {
    const attempt = genericAdapter.read(loadPage("generic-og-job.html"), URL_);
    expect(attempt.outcome).toBe("read");
    expect(attempt.job).toMatchObject({
      title: "Backend Developer",
      company: "Brightway",
      location: "Amsterdam, Netherlands",
    });
    expect(attempt.job?.description).toContain("- Own PostgreSQL schemas");
    expect(attempt.job?.description).not.toContain("Privacy and cookies");
    expect(attempt.job?.description).not.toContain("About us");
  });

  it("names the company after the host when the page does not", () => {
    const doc = loadPage("generic-og-job.html");
    doc.querySelector('meta[property="og:site_name"]')?.remove();
    const attempt = genericAdapter.read(doc, URL_);
    expect(attempt.job?.company).toBe("Brightway Example");
  });

  it("uses the body without its menus when there is no main element", () => {
    const doc = loadPage("generic-og-job.html");
    const main = doc.querySelector("main");
    if (main) {
      const wrapper = doc.createElement("div");
      wrapper.innerHTML = main.innerHTML;
      main.replaceWith(wrapper);
    }
    const attempt = genericAdapter.read(doc, URL_);
    expect(attempt.outcome).toBe("read");
    expect(attempt.job?.description).not.toContain("Privacy and cookies");
    expect(attempt.job?.description).not.toContain("About us");
  });

  it("says not-a-job for an article that does not talk like a job", () => {
    const attempt = genericAdapter.read(loadPage("generic-article.html"), URL_);
    expect(attempt).toMatchObject({ job: null, outcome: "not-a-job" });
    expect(attempt.probes.find((p) => p.name === "job words")?.found).toBe(0);
  });

  it("does not take a page for a job because it uses a few everyday or job-like words", () => {
    const page = (text: string) => {
      const doc = loadPage("generic-article.html");
      const article = doc.querySelector("article");
      if (article) article.innerHTML = `<h1>Our new docs</h1><p>${text}</p>`;
      return genericAdapter.read(doc, URL_);
    };
    const filler =
      "The team wrote this page to explain how the new documentation tool works. ".repeat(3);
    expect(
      page(
        `${filler} You will find the benefits listed below. Apply the changes and see the salary of effort saved.`,
      ).outcome,
    ).toBe("not-a-job");
    expect(
      page(
        `${filler} The requirements of the tool and 3 years of experience with it are described here.`,
      ).outcome,
    ).toBe("not-a-job");
    expect(
      page(`${filler} We are looking for feedback. Requirements and responsibilities are listed.`)
        .outcome,
    ).toBe("read");
  });

  it("says too-short for a job whose description is a stub", () => {
    const attempt = genericAdapter.read(loadPage("generic-short-job.html"), URL_);
    expect(attempt).toMatchObject({ job: null, outcome: "too-short", title: "Office Assistant" });
  });

  it("reports probes as counts and lengths only", () => {
    const { probes } = genericAdapter.read(loadPage("generic-og-job.html"), URL_);
    expect(probes.map((p) => p.name)).toEqual([
      "json-ld JobPosting",
      "h1",
      'meta[property="og:title"]',
      'meta[property="og:site_name"]',
      'main, article, [role="main"]',
      "job words",
    ]);
    expect(JSON.stringify(probes)).not.toContain("Brightway");
  });
});

describe("generic canonical url", () => {
  const key = (url: string) => genericAdapter.canonicalUrl(new URL(url));

  it("drops tracking parameters, the fragment and a trailing slash, and keeps what names the job", () => {
    expect(key("https://acme.example/careers/dev/?utm_source=x&gh_src=y&fbclid=z#apply")).toBe(
      "https://acme.example/careers/dev",
    );
    expect(key("https://acme.example/jobs?job=123&utm_medium=mail")).toBe(
      "https://acme.example/jobs?job=123",
    );
    expect(key("https://acme.example/jobs?gh_jid=77&gh_src=a")).toBe(
      "https://acme.example/jobs?gh_jid=77",
    );
  });

  it("gives two tracking variants of one job the same key, whatever the parameter order", () => {
    expect(key("https://acme.example/jobs?b=2&a=1&utm_source=x")).toBe(
      key("https://acme.example/jobs?a=1&b=2&ref=newsletter"),
    );
  });
});

describe("adapterFor", () => {
  it("gives the named sites their own adapters and never the generic one", () => {
    const named: [string, string][] = [
      ["https://www.linkedin.com/jobs/view/3900000001/", "linkedin"],
      ["https://job-boards.greenhouse.io/acme/jobs/4100000001", "greenhouse"],
      ["https://jobs.lever.co/acme/0b1c2d3e-0000-4000-8000-000000000002", "lever"],
    ];
    for (const [url, site] of named) expect(adapterFor(new URL(url))?.site).toBe(site);
  });

  it("falls to the generic adapter for any other https page, and to nothing for other schemes", () => {
    expect(adapterFor(new URL("https://careers.acme.example/jobs/1"))?.site).toBe("generic");
    expect(adapterFor(new URL("https://www.linkedin.com/feed/"))?.site).toBe("generic");
    expect(adapterFor(new URL("http://acme.example/jobs/1"))).toBeUndefined();
    expect(adapterFor(new URL("chrome://extensions"))).toBeUndefined();
  });
});
