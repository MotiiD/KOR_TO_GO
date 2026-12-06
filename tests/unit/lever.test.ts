import { describe, expect, it } from "vitest";
import { leverAdapter } from "../../src/sites/lever";
import { loadPage } from "../helpers/pages";

const JOB_URL = new URL("https://jobs.lever.co/paperlane/0b1c2d3e-0000-4000-8000-000000000002");

describe("lever adapter", () => {
  it("reads the job from JSON-LD", () => {
    const { job } = leverAdapter.read(loadPage("lever-job.html"), JOB_URL);
    expect(job).toMatchObject({
      url: "https://jobs.lever.co/paperlane/0b1c2d3e-0000-4000-8000-000000000002",
      site: "lever",
      title: "Frontend Engineer",
      company: "Paperlane",
      location: "Remote (Europe)",
    });
    expect(job?.description).toContain(
      "- Build accessible React and TypeScript interfaces\n- Own the design",
    );
  });

  it("falls back to selectors, keeping each section of the description", () => {
    const { job } = leverAdapter.read(loadPage("lever-no-jsonld.html"), JOB_URL);
    expect(job).toMatchObject({
      title: "Frontend Engineer",
      company: "Paperlane",
      location: "Remote (Europe)",
    });
    expect(job?.description).toContain("needs a frontend engineer for its web app.");
    expect(job?.description).toContain("What you will do\n\n- Build accessible React");
    expect(job?.description).not.toContain("Apply for this job");
  });

  it("returns null for a page it cannot read", () => {
    expect(leverAdapter.read(loadPage("broken-job.html"), JOB_URL).job).toBeNull();
  });

  it("matches job and apply pages, not the company list", () => {
    const id = "0b1c2d3e-0000-4000-8000-000000000002";
    expect(leverAdapter.matches(new URL(`https://jobs.lever.co/paperlane/${id}`))).toBe(true);
    expect(leverAdapter.matches(new URL(`https://jobs.lever.co/paperlane/${id}/apply`))).toBe(true);
    expect(leverAdapter.matches(new URL("https://jobs.lever.co/paperlane"))).toBe(false);
    expect(leverAdapter.matches(new URL("https://jobs.lever.co/paperlane/not-an-id"))).toBe(false);
    expect(leverAdapter.matches(new URL(`https://example.com/paperlane/${id}`))).toBe(false);
  });

  it("builds the canonical url without /apply or query", () => {
    const id = "0b1c2d3e-0000-4000-8000-000000000002";
    expect(
      leverAdapter.canonicalUrl(
        new URL(`https://jobs.lever.co/paperlane/${id}/apply?lever-source=x`),
      ),
    ).toBe(`https://jobs.lever.co/paperlane/${id}`);
  });
});
