import { describe, expect, it } from "vitest";
import { readJobPostingJsonLd } from "../../src/sites/jsonld";

function docWith(...scripts: string[]): Document {
  const html = scripts.map((s) => `<script type="application/ld+json">${s}</script>`).join("");
  return new DOMParser().parseFromString(
    `<html><head>${html}</head><body></body></html>`,
    "text/html",
  );
}

const posting = {
  "@type": "JobPosting",
  title: "Backend Developer",
  description: "<p>Build APIs.</p>",
  hiringOrganization: { name: "Acme" },
  jobLocation: {
    address: { addressLocality: "Berlin", addressRegion: "BE", addressCountry: "DE" },
  },
};

describe("readJobPostingJsonLd", () => {
  it("finds a JobPosting inside an @graph", () => {
    const doc = docWith(
      JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [{ "@type": "WebSite" }, posting],
      }),
    );
    expect(readJobPostingJsonLd(doc)).toEqual({
      title: "Backend Developer",
      company: "Acme",
      location: "Berlin, BE, DE",
      description: "Build APIs.",
    });
  });

  it("finds a JobPosting inside an array", () => {
    const doc = docWith(JSON.stringify([{ "@type": "Organization", name: "Acme" }, posting]));
    expect(readJobPostingJsonLd(doc)?.title).toBe("Backend Developer");
  });

  it("ignores other types and unreadable scripts", () => {
    const doc = docWith("not json", JSON.stringify({ "@type": "Organization", name: "Acme" }));
    expect(readJobPostingJsonLd(doc)).toBeNull();
  });

  it("skips a JobPosting that is missing required fields and uses the next one", () => {
    const doc = docWith(JSON.stringify({ "@type": "JobPosting" }), JSON.stringify(posting));
    expect(readJobPostingJsonLd(doc)?.company).toBe("Acme");
  });

  it("handles a string organization, an array of places and remote jobs", () => {
    const doc = docWith(
      JSON.stringify({
        ...posting,
        hiringOrganization: "Solo Corp",
        jobLocation: [{ address: "Lisbon, Portugal" }],
      }),
    );
    expect(readJobPostingJsonLd(doc)).toMatchObject({
      company: "Solo Corp",
      location: "Lisbon, Portugal",
    });

    const remote = docWith(
      JSON.stringify({ ...posting, jobLocation: undefined, jobLocationType: "TELECOMMUTE" }),
    );
    expect(readJobPostingJsonLd(remote)?.location).toBe("Remote");
  });
});
