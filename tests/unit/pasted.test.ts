import { describe, expect, it } from "vitest";
import { buildPastedJob } from "../../src/sites/pasted";

const fields = {
  title: "Dev",
  company: "Acme",
  location: "Berlin",
  description: "Text of the job.",
};

describe("buildPastedJob", () => {
  it("keeps the canonical url of the job page the user is on", () => {
    const job = buildPastedJob(
      fields,
      new URL("https://jobs.lever.co/acme/0b1c2d3e-0000-4000-8000-000000000002/apply"),
    );
    expect(job).toMatchObject({
      site: "pasted",
      url: "https://jobs.lever.co/acme/0b1c2d3e-0000-4000-8000-000000000002",
    });
  });

  it("keeps the canonical url of any other https page, without its tracking parameters", () => {
    const job = buildPastedJob(
      fields,
      new URL("https://careers.acme.example/jobs?job=12&utm_source=mail#apply"),
    );
    expect(job.url).toBe("https://careers.acme.example/jobs?job=12");
  });

  it("uses a stable hash url elsewhere", () => {
    const a = buildPastedJob(fields, new URL("http://example.com/"));
    const b = buildPastedJob(fields, null);
    const c = buildPastedJob({ ...fields, description: "Another text." }, null);
    expect(a.url).toMatch(/^pasted:[0-9a-f]+$/);
    expect(a.url).toBe(b.url);
    expect(c.url).not.toBe(a.url);
  });
});
