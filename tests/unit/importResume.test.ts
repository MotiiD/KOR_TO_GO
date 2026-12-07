import { describe, expect, it } from "vitest";
import { importResume } from "../../src/importResume";
import { ResumeSchema } from "../../src/model";
import { resumeToText } from "../../src/resumeText";
import { makeFullResume, makeImportReply, makeResume } from "../helpers/factories";
import { createLlmStub, messagesOf } from "../helpers/llmStub";

const source = resumeToText(makeResume());

function run(steps: Parameters<typeof createLlmStub>[0], text = source) {
  const stub = createLlmStub(steps);
  return { stub, result: importResume(text, "my/model", { apiKey: "k", fetchFn: stub.fetch }) };
}

describe("importResume", () => {
  it("turns a good reply into a draft resume that passes the resume schema", async () => {
    const { result } = run([{ content: makeImportReply(), costUsd: 0.004 }]);
    const imported = await result;

    const parsed = ResumeSchema.safeParse(imported.resume);
    expect(parsed.success).toBe(true);
    expect(imported.resume).toMatchObject({
      label: "Backend Developer",
      headline: "Backend Developer",
      city: "Lisbon",
      contact: { fullName: "Alex Rivera" },
    });
    expect(imported.resume.experience.map((e) => e.employer)).toEqual([
      "Northwind Logistics",
      "Brightside Software",
    ]);
    expect(imported.resume.experience[0]?.bullets).toHaveLength(3);
    expect(imported.costUsd).toBe(0.004);
    expect(imported.warnings).toEqual([]);
  });

  it("gives every entry and bullet its own id, and each draft a new resume id", async () => {
    const a = await run([{ content: makeImportReply() }]).result;
    const b = await run([{ content: makeImportReply() }]).result;
    const ids = [
      ...a.resume.experience.flatMap((e) => [e.id, ...e.bullets.map((x) => x.id)]),
      ...a.resume.education.map((e) => e.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    expect(a.resume.id).not.toBe(b.resume.id);
  });

  it("sends the text with a prompt that says to copy, and uses the model it is given", async () => {
    const { stub, result } = run([{ content: makeImportReply() }]);
    await result;
    const { system, user } = messagesOf(stub.calls[0]);
    expect(stub.calls[0]?.model).toBe("my/model");
    expect(system).toContain("copy what the resume says");
    expect(user).toContain("Northwind Logistics");
    expect(stub.calls[0]?.body).toMatchObject({ temperature: 0 });
  });

  it("returns what the model could not place, trimmed", async () => {
    const { result } = run([
      {
        content: makeImportReply(makeResume(), {
          leftOut: ["Languages: English, Portuguese ", " ", ""],
        }),
      },
    ]);
    expect((await result).leftOut).toEqual(["Languages: English, Portuguese"]);
  });

  it("lists numbers that are not in the file instead of dropping the draft", async () => {
    const reply = makeImportReply(makeResume(), {
      summary: "Backend developer who cut costs by 99% and 12 incidents.",
    });
    const imported = await run([{ content: reply }]).result;
    expect(imported.warnings).toEqual(["Not found in your file: 99, 12"]);
    expect(imported.resume.summary).toContain("99%");
  });

  it("does not warn about numbers the file does have, however they are written", async () => {
    const reply = makeImportReply(makeResume(), {
      summary: "6 years of experience; 2 million requests; 1,000 users.",
    });
    const text = `${source}\n1000 users and 2 million requests`;
    expect((await run([{ content: reply }], text).result).warnings).toEqual([]);
  });

  it("retries a reply that fails the schema and then returns the error", async () => {
    const bad = { content: { headline: "x" }, costUsd: 0.002 };
    const failed = run([bad, bad, bad]);
    await expect(failed.result).rejects.toThrow("did not match the expected format");
    expect(failed.stub.calls).toHaveLength(3);

    const recovered = run([bad, { content: makeImportReply(), costUsd: 0.003 }]);
    const imported = await recovered.result;
    expect(imported.costUsd).toBeCloseTo(0.005);
  });

  it("drops blank bullets and skills, and trims what it keeps", async () => {
    const reply = makeImportReply(makeResume(), {
      skills: [" TypeScript ", "", "  "],
      experience: [
        {
          employer: " Northwind Logistics ",
          title: "Senior Backend Developer",
          start: "2021-03",
          end: "Present",
          bullets: [" Built REST APIs. ", "  ", ""],
        },
      ],
    });
    const { resume } = await run([{ content: reply }]).result;
    expect(resume.skills).toEqual(["TypeScript"]);
    expect(resume.experience[0]?.employer).toBe("Northwind Logistics");
    expect(resume.experience[0]?.bullets.map((b) => b.text)).toEqual(["Built REST APIs."]);
  });
});

describe("importResume with projects, certifications and languages", () => {
  const full = makeFullResume();
  const fullText = resumeToText(full);

  it("builds all three sections, and the draft passes the resume schema", async () => {
    const imported = await run([{ content: makeImportReply(full) }], fullText).result;
    expect(ResumeSchema.safeParse(imported.resume).success).toBe(true);
    expect(imported.resume.projects.map((p) => p.name)).toEqual(["Route Planner", "Invoice Bot"]);
    expect(imported.resume.projects[0]).toMatchObject({
      link: "https://github.com/alex-rivera-example/route-planner",
    });
    expect(imported.resume.projects[0]?.bullets).toHaveLength(2);
    expect(imported.resume.certifications.map((c) => [c.name, c.issuer, c.date])).toEqual([
      ["AWS Certified Developer - Associate", "Amazon Web Services", "2023"],
      ["Professional Scrum Master I", "Scrum.org", ""],
    ]);
    expect(imported.resume.languages.map((l) => [l.name, l.level])).toEqual([
      ["English", "Fluent"],
      ["Portuguese", "Native"],
      ["Spanish", ""],
    ]);
    expect(imported.warnings).toEqual([]);
    expect(imported.leftOut).toEqual([]);
  });

  it("gives every project, bullet, certification and language its own id", async () => {
    const { resume } = await run([{ content: makeImportReply(full) }], fullText).result;
    const ids = [
      ...resume.experience.flatMap((e) => [e.id, ...e.bullets.map((b) => b.id)]),
      ...resume.projects.flatMap((p) => [p.id, ...p.bullets.map((b) => b.id)]),
      ...resume.education.map((e) => e.id),
      ...resume.certifications.map((c) => c.id),
      ...resume.languages.map((l) => l.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("still returns what has no place, such as interests", async () => {
    const reply = makeImportReply(full, { leftOut: ["Interests: chess"] });
    expect((await run([{ content: reply }], fullText).result).leftOut).toEqual([
      "Interests: chess",
    ]);
  });

  it("lists a number that only a certification, a project or a language adds", async () => {
    const reply = makeImportReply(full, {
      certifications: [{ name: "Cloud 41 Pro", issuer: "Org", date: "2099" }],
      projects: [{ name: "Planner 77", link: "", bullets: ["Built it."] }],
      languages: [{ name: "Spanish", level: "C1" }],
    });
    const { warnings } = await run([{ content: reply }], fullText).result;
    expect(warnings).toEqual(["Not found in your file: 77, 41, 2099, 1"]);
  });

  it("drops blank project bullets and trims the new sections", async () => {
    const reply = makeImportReply(full, {
      projects: [{ name: " Planner ", link: " ", bullets: [" Built it. ", " ", ""] }],
      certifications: [{ name: " AWS ", issuer: " Amazon ", date: " 2023 " }],
      languages: [{ name: " English ", level: " Fluent " }],
    });
    const { resume } = await run([{ content: reply }], fullText).result;
    expect(resume.projects).toEqual([
      {
        id: "proj-1",
        name: "Planner",
        link: "",
        bullets: [{ id: "b-proj-1-1", text: "Built it." }],
      },
    ]);
    expect(resume.certifications[0]).toMatchObject({ name: "AWS", issuer: "Amazon", date: "2023" });
    expect(resume.languages[0]).toMatchObject({ name: "English", level: "Fluent" });
  });

  it("asks for the three sections in the prompt and the schema", async () => {
    const { stub, result } = run([{ content: makeImportReply(full) }], fullText);
    await result;
    const { system } = messagesOf(stub.calls[0]);
    expect(system).toContain("Projects go in projects");
    expect(JSON.stringify(stub.calls[0]?.body)).toContain('"certifications"');
    expect(JSON.stringify(stub.calls[0]?.body)).toContain('"languages"');
  });
});
