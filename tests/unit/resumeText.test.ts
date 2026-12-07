import { describe, expect, it } from "vitest";
import { resumeToLines, resumeToText } from "../../src/resumeText";
import { makeFullResume, makeResume } from "../helpers/factories";

describe("resumeToText", () => {
  it("lists every section in order", () => {
    const text = resumeToText(makeResume());
    const order = [
      "Alex Rivera",
      "Backend Developer",
      "SUMMARY",
      "SKILLS",
      "EXPERIENCE",
      "EDUCATION",
    ];
    const positions = order.map((part) => text.indexOf(part));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(text).toContain("Senior Backend Developer - Northwind Logistics | 2021-03-Present");
    expect(text).toContain(
      "- Built REST APIs in Node.js and TypeScript that serve 2 million requests per day.",
    );
    expect(text).toContain("TypeScript, Node.js, Python, MySQL, Docker, REST APIs");
    expect(text).toContain("BSc Computer Science - University of Porto | 2014-2018");
  });

  it("writes dates with whichever of start and end exists", () => {
    const education = [
      { id: "a", school: "CompTIA", degree: "Security+", start: "", end: "2025" },
      { id: "b", school: "Uni", degree: "BSc", start: "2014", end: "" },
    ];
    const text = resumeToText(makeResume({ education }));
    expect(text).toContain("Security+ - CompTIA | 2025");
    expect(text).toContain("BSc - Uni | 2014");
    expect(text).not.toContain("| -");
  });

  it("puts the city in the contact line, including Open to relocation", () => {
    const text = resumeToText(makeResume({ city: "Lisbon · Open to relocation" }));
    expect(text).toContain("Lisbon · Open to relocation | alex.rivera@example.com");
  });

  it("leaves out empty sections", () => {
    const lines = resumeToLines(makeResume({ summary: "", skills: [], education: [] }));
    expect(lines.map((l) => l.text)).not.toContain("SUMMARY");
    expect(lines.map((l) => l.text)).not.toContain("SKILLS");
    expect(lines.map((l) => l.text)).not.toContain("EDUCATION");
  });
});

describe("resumeToText with the newer sections", () => {
  it("adds Projects after Experience, and Certifications and Languages after Education", () => {
    const text = resumeToText(makeFullResume());
    const order = ["EXPERIENCE", "PROJECTS", "EDUCATION", "CERTIFICATIONS", "LANGUAGES"];
    const positions = order.map((part) => text.indexOf(part));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("writes a project, a certification and the languages in one layout", () => {
    const text = resumeToText(makeFullResume());
    expect(text).toContain("Route Planner - https://github.com/alex-rivera-example/route-planner");
    expect(text).toContain(
      "- Open source delivery route planner in TypeScript with 150 GitHub stars.",
    );
    expect(text).toContain("Invoice Bot\n");
    expect(text).toContain("AWS Certified Developer - Associate - Amazon Web Services | 2023");
    expect(text).toContain("Professional Scrum Master I - Scrum.org\n");
    expect(text).toContain("English (Fluent), Portuguese (Native), Spanish");
  });

  it("bolds the name of a project and a certification, and nothing else of them", () => {
    const lines = resumeToLines(makeFullResume());
    const project = lines.find((line) => line.lead === "Route Planner");
    const cert = lines.find((line) => line.lead === "Professional Scrum Master I");
    expect(project).toMatchObject({ kind: "subheading" });
    expect(cert).toMatchObject({ kind: "subheading", text: " - Scrum.org" });
  });

  it("adds nothing for a resume without them", () => {
    const text = resumeToText(makeResume());
    for (const heading of ["PROJECTS", "CERTIFICATIONS", "LANGUAGES"]) {
      expect(text).not.toContain(heading);
    }
  });
});
