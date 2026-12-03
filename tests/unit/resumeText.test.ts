import { describe, expect, it } from "vitest";
import { resumeToLines, resumeToText } from "../../src/resumeText";
import { makeResume } from "../helpers/factories";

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
