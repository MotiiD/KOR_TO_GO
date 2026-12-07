import type { BrowserContext, Page } from "@playwright/test";
import { buildDocx } from "../../src/docx";
import { buildPdf } from "../../src/pdf";
import { resumeToText } from "../../src/resumeText";
import { expect, readStorage, routeLlm, seedStorage, test } from "../helpers/extension";
import {
  makeFullResume,
  makeImportReply,
  makeProfile,
  makeResume,
  makeSettings,
  withoutSections,
} from "../helpers/factories";
import { createLlmStub, type StubStep } from "../helpers/llmStub";

test("a new resume is prefilled from the profile, then edited and deleted", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await seedStorage(panel, { profile: makeProfile() });
  await panel.reload();
  await panel.getByRole("tab", { name: "Resumes" }).click();

  await panel.getByRole("button", { name: "New resume" }).click();
  await expect(panel.getByLabel("Full name")).toHaveValue("Alex Rivera");
  await expect(panel.getByLabel("Email")).toHaveValue("alex.rivera@example.com");
  await expect(panel.getByLabel("City", { exact: true })).toHaveValue("Lisbon");

  await panel.getByLabel("Label").fill("Backend");
  await panel.getByLabel("Headline title").fill("Backend Developer");
  await panel.getByRole("button", { name: "Add experience" }).click();
  const experience = panel.getByRole("group", { name: "Experience 1" });
  await experience.getByLabel("Employer").fill("Northwind Logistics");
  await experience.getByLabel("Title").fill("Senior Backend Developer");
  await experience.getByLabel("Start").fill("2021-03");
  await experience.getByLabel("Bullet 1").fill("Built REST APIs.");
  await experience.getByRole("button", { name: "Add bullet" }).click();
  await experience.getByLabel("Bullet 2").fill("Mentored 3 developers.");
  await experience.getByRole("button", { name: "Move up" }).last().click();
  await expect(experience.getByLabel("Bullet 1")).toHaveValue("Mentored 3 developers.");
  await panel.getByLabel("Skills (one per line)").fill("TypeScript\nMySQL");
  await panel.getByRole("button", { name: "Save" }).click();

  await expect(panel.getByText("Backend", { exact: true })).toBeVisible();
  await expect(panel.getByText("Backend Developer · Lisbon")).toBeVisible();

  await panel.getByRole("button", { name: "Edit" }).click();
  await expect(panel.getByLabel("Headline title")).toHaveValue("Backend Developer");
  await panel.getByLabel("Headline title").fill("Platform Engineer");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Platform Engineer · Lisbon")).toBeVisible();

  await panel.getByRole("button", { name: "Delete" }).click();
  await expect(panel.getByText("No base resumes yet.")).toBeVisible();
});

test("an empty employer or an entry with no bullets shows a field error and does not save", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Resumes" }).click();
  await panel.getByRole("button", { name: "New resume" }).click();
  await panel.getByLabel("Label").fill("Backend");
  await panel.getByLabel("Headline title").fill("Backend Developer");
  await panel.getByRole("button", { name: "Add experience" }).click();

  const experience = panel.getByRole("group", { name: "Experience 1" });
  await experience.getByLabel("Title").fill("Developer");
  await experience.getByLabel("Start").fill("2020");
  await experience.getByLabel("Bullet 1").fill("Did things.");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(experience.getByRole("alert")).toHaveText("Required");

  await experience.getByLabel("Employer").fill("Acme");
  await experience.getByRole("button", { name: "Remove bullet" }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(experience.getByRole("alert").first()).toHaveText("Add at least one bullet");

  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(panel.getByText("No base resumes yet.")).toBeVisible();
});

test("the Job tab asks for the key and a resume, then goes to the tab", async ({ openPanel }) => {
  const panel = await openPanel();
  await expect(panel.getByText("Add your OpenRouter API key.")).toBeVisible();
  await expect(panel.getByText("Create a base resume.")).toBeVisible();
  await panel.getByRole("button", { name: "Open Resumes" }).click();
  await expect(panel.getByRole("heading", { name: "Base resumes" })).toBeVisible();
});

async function openImport(
  context: BrowserContext,
  openPanel: () => Promise<Page>,
  steps: StubStep[],
  settings = makeSettings(),
) {
  const stub = createLlmStub(steps);
  await routeLlm(context, stub);
  const panel = await openPanel();
  await seedStorage(panel, { profile: makeProfile(), settings });
  await panel.reload();
  await panel.getByRole("tab", { name: "Resumes" }).click();
  await panel.getByRole("button", { name: "Import resume" }).click();
  return { panel, stub };
}

const imported: StubStep = {
  content: makeImportReply(makeResume(), { leftOut: ["Languages: English, Portuguese"] }),
  costUsd: 0.004,
};

async function expectDraftThenSave(panel: Page) {
  await expect(panel.getByText("Imported. Check every field, then save.")).toBeVisible();
  await expect(panel.getByText("Languages: English, Portuguese")).toBeVisible();
  await expect(panel.getByText("Cost: $0.004")).toBeVisible();
  await expect(panel.getByLabel("Label")).toHaveValue("Backend Developer");
  await expect(panel.getByLabel("Full name")).toHaveValue("Alex Rivera");
  await expect(
    panel.getByRole("group", { name: "Experience 1" }).getByLabel("Employer"),
  ).toHaveValue("Northwind Logistics");
  // Rule 9: a draft is in the form and nowhere else until Save.
  expect(await readStorage(panel, "local")).not.toHaveProperty("resumes");

  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Backend Developer \u00b7 Lisbon")).toBeVisible();
  const stored = await readStorage(panel, "local");
  expect(stored).toHaveProperty("resumes");
  expect(JSON.stringify(stored)).toContain("Northwind Logistics");
}

test("Import from a PDF opens a draft to check, and saves only on Save", async ({
  context,
  openPanel,
}) => {
  const { panel, stub } = await openImport(context, openPanel, [imported]);
  const bytes = await buildPdf(makeResume());
  await panel.getByLabel("Resume file").setInputFiles({
    name: "resume.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(bytes),
  });
  await panel.getByRole("button", { name: "Read resume" }).click();

  await expectDraftThenSave(panel);
  expect(stub.calls).toHaveLength(1);
  const body = JSON.stringify(stub.calls[0]?.body);
  expect(body).toContain("Northwind Logistics");
});

test("Import from a DOCX works the same way", async ({ context, openPanel }) => {
  const { panel } = await openImport(context, openPanel, [imported]);
  const bytes = await buildDocx(makeResume());
  await panel.getByLabel("Resume file").setInputFiles({
    name: "resume.docx",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: Buffer.from(bytes),
  });
  await panel.getByRole("button", { name: "Read resume" }).click();
  await expectDraftThenSave(panel);
});

test("Import from pasted text works the same way", async ({ context, openPanel }) => {
  const { panel, stub } = await openImport(context, openPanel, [imported]);
  await expect(panel.getByRole("button", { name: "Read resume" })).toBeDisabled();
  await panel
    .getByLabel("Or paste the text")
    .fill("Alex Rivera\nBackend Developer\nNorthwind Logistics");
  await panel.getByRole("button", { name: "Read resume" }).click();
  await expectDraftThenSave(panel);
  expect(JSON.stringify(stub.calls[0]?.body)).toContain("Alex Rivera");
});

test("numbers that are not in the file are listed above the draft", async ({
  context,
  openPanel,
}) => {
  const invented = makeImportReply(makeResume(), { summary: "Cut costs by 99%." });
  const { panel } = await openImport(context, openPanel, [{ content: invented }]);
  await panel.getByLabel("Or paste the text").fill(resumeToText(makeResume()));
  await panel.getByRole("button", { name: "Read resume" }).click();
  await expect(panel.getByText("Not found in your file: 99")).toBeVisible();
});

test("a failing import call shows the reason and leaves storage untouched", async ({
  context,
  openPanel,
}) => {
  const { panel, stub } = await openImport(context, openPanel, [
    { status: 500 },
    { status: 500 },
    { status: 500 },
  ]);
  await panel.getByLabel("Or paste the text").fill("Alex Rivera, Backend Developer");
  await panel.getByRole("button", { name: "Read resume" }).click();

  await expect(panel.getByRole("alert")).toContainText("OpenRouter returned HTTP 500");
  await expect(panel.getByRole("button", { name: "Read resume" })).toBeEnabled();
  expect(stub.calls).toHaveLength(3);
  expect(await readStorage(panel, "local")).not.toHaveProperty("resumes");
});

test("a file with no text and a missing key are explained without a call", async ({
  context,
  openPanel,
}) => {
  const { panel, stub } = await openImport(context, openPanel, [], makeSettings({ apiKey: "" }));
  await panel.getByLabel("Or paste the text").fill("Alex Rivera");
  await panel.getByRole("button", { name: "Read resume" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Add your OpenRouter API key in Settings");

  await panel.getByRole("button", { name: "Cancel" }).click();
  await expect(panel.getByText("No base resumes yet.")).toBeVisible();
  expect(stub.calls).toHaveLength(0);
});

test("after a file that can't be read, pasting the text works", async ({ context, openPanel }) => {
  const { panel, stub } = await openImport(context, openPanel, [imported]);
  await panel.getByLabel("Resume file").setInputFiles({
    name: "scan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("not really a pdf"),
  });
  await panel.getByRole("button", { name: "Read resume" }).click();
  await expect(panel.getByRole("alert")).toHaveText(
    "Couldn't read this file. Paste the text instead.",
  );
  expect(stub.calls).toHaveLength(0);

  await panel.getByLabel("Or paste the text").fill(resumeToText(makeResume()));
  await panel.getByRole("button", { name: "Read resume" }).click();
  await expectDraftThenSave(panel);
  expect(stub.calls).toHaveLength(1);
});

async function startNewResume(panel: Page) {
  await seedStorage(panel, { profile: makeProfile() });
  await panel.reload();
  await panel.getByRole("tab", { name: "Resumes" }).click();
  await panel.getByRole("button", { name: "New resume" }).click();
  await panel.getByLabel("Label").fill("Backend");
  await panel.getByLabel("Headline title").fill("Backend Developer");
}

test("a resume keeps a project, a certification and a language through save and edit", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await startNewResume(panel);

  await panel.getByRole("button", { name: "Add project" }).click();
  const project = panel.getByRole("group", { name: "Project 1" });
  await project.getByLabel("Project name").fill("Route Planner");
  await project
    .getByLabel("Project link")
    .fill("https://github.com/alex-rivera-example/route-planner");
  await project.getByLabel("Bullet 1").fill("Open source route planner.");
  await project.getByRole("button", { name: "Add bullet" }).click();
  await project.getByLabel("Bullet 2").fill("Added a cache.");
  await panel.getByRole("button", { name: "Add certification" }).click();
  const cert = panel.getByRole("group", { name: "Certification 1" });
  await cert.getByLabel("Certification name").fill("AWS Certified Developer");
  await cert.getByLabel("Issuer").fill("Amazon Web Services");
  await cert.getByLabel("Date").fill("2023");
  await panel.getByRole("button", { name: "Add language" }).click();
  const language = panel.getByRole("group", { name: "Language 1" });
  await language.getByLabel("Language").fill("English");
  await language.getByLabel("Level").fill("Fluent");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Backend Developer \u00b7 Lisbon")).toBeVisible();

  await panel.reload();
  await panel.getByRole("tab", { name: "Resumes" }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await expect(
    panel.getByRole("group", { name: "Project 1" }).getByLabel("Project name"),
  ).toHaveValue("Route Planner");
  await expect(panel.getByRole("group", { name: "Project 1" }).getByLabel("Bullet 2")).toHaveValue(
    "Added a cache.",
  );
  await expect(
    panel.getByRole("group", { name: "Certification 1" }).getByLabel("Issuer"),
  ).toHaveValue("Amazon Web Services");
  await expect(panel.getByRole("group", { name: "Language 1" }).getByLabel("Level")).toHaveValue(
    "Fluent",
  );

  await panel.getByRole("button", { name: "Remove project" }).click();
  await panel.getByRole("button", { name: "Remove certification" }).click();
  await panel.getByRole("button", { name: "Remove language" }).click();
  await panel.getByRole("button", { name: "Save" }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await expect(
    panel.getByRole("group", { name: /^(Project|Certification|Language) 1$/ }),
  ).toHaveCount(0);
});

test("the entries and bullets of every section can be moved up and down", async ({ openPanel }) => {
  const panel = await openPanel();
  await startNewResume(panel);

  const group = (noun: string, n: number) => panel.getByRole("group", { name: `${noun} ${n}` });
  for (const [button, noun, label] of [
    ["Add project", "Project", "Project name"],
    ["Add certification", "Certification", "Certification name"],
    ["Add language", "Language", "Language"],
  ] as const) {
    for (const name of ["Alpha", "Beta"]) {
      await panel.getByRole("button", { name: button }).click();
      await panel
        .getByRole("group", { name: new RegExp(`^${noun} \\d$`) })
        .last()
        .getByLabel(label)
        .fill(name);
    }
    await group(noun, 2)
      .getByRole("button", { name: `Move ${noun.toLowerCase()} up` })
      .click();
    await expect(group(noun, 1).getByLabel(label)).toHaveValue("Beta");
    await expect(group(noun, 2).getByLabel(label)).toHaveValue("Alpha");
    await expect(
      group(noun, 1).getByRole("button", { name: `Move ${noun.toLowerCase()} up` }),
    ).toBeDisabled();
    await group(noun, 1)
      .getByRole("button", { name: `Move ${noun.toLowerCase()} down` })
      .click();
    await expect(group(noun, 1).getByLabel(label)).toHaveValue("Alpha");
    await expect(group(noun, 2).getByLabel(label)).toHaveValue("Beta");
  }

  // The bullets of a project reorder too, and each project keeps its own.
  const project = group("Project", 1);
  await project.getByLabel("Bullet 1").fill("First");
  await project.getByRole("button", { name: "Add bullet" }).click();
  await project.getByLabel("Bullet 2").fill("Second");
  await project.getByRole("button", { name: "Move up" }).last().click();
  await expect(project.getByLabel("Bullet 1")).toHaveValue("Second");
  await expect(group("Project", 2).getByLabel("Bullet 1")).toHaveValue("");
});

test("an error does not stay on the wrong entry after an entry moves", async ({ openPanel }) => {
  const panel = await openPanel();
  await startNewResume(panel);
  for (const name of ["Alpha", ""]) {
    await panel.getByRole("button", { name: "Add certification" }).click();
    const cert = panel.getByRole("group", { name: /^Certification \d$/ }).last();
    await cert.getByLabel("Certification name").fill(name);
    await cert.getByLabel("Issuer").fill("Issuer");
  }
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("group", { name: "Certification 2" }).getByRole("alert")).toHaveText(
    "Required",
  );

  await panel
    .getByRole("group", { name: "Certification 2" })
    .getByRole("button", { name: "Move certification up" })
    .click();
  await expect(
    panel.getByRole("group", { name: "Certification 1" }).getByRole("alert"),
  ).toHaveCount(0);
  await expect(
    panel.getByRole("group", { name: "Certification 2" }).getByRole("alert"),
  ).toHaveCount(0);
});

test("an empty certification name or issuer, or a project with no bullet, shows its error and does not save", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await startNewResume(panel);

  await panel.getByRole("button", { name: "Add project" }).click();
  const project = panel.getByRole("group", { name: "Project 1" });
  await project.getByLabel("Project name").fill("Route Planner");
  await project.getByLabel("Bullet 1").fill("Open source.");
  await project.getByRole("button", { name: "Remove bullet" }).click();
  await panel.getByRole("button", { name: "Add certification" }).click();
  await panel.getByRole("button", { name: "Add language" }).click();
  await panel.getByRole("button", { name: "Save" }).click();

  await expect(project.getByRole("alert")).toHaveText("Add at least one bullet");
  const cert = panel.getByRole("group", { name: "Certification 1" });
  await expect(cert.getByRole("alert")).toHaveText(["Required", "Required"]);
  await expect(panel.getByRole("group", { name: "Language 1" }).getByRole("alert")).toHaveText(
    "Required",
  );
  expect(await readStorage(panel, "local")).not.toHaveProperty("resumes");
});

test("a resume saved before the sections existed opens and saves with them empty", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await seedStorage(panel, { profile: makeProfile(), resumes: [withoutSections(makeResume())] });
  await panel.reload();
  await panel.getByRole("tab", { name: "Resumes" }).click();
  await panel.getByRole("button", { name: "Edit" }).click();
  await expect(panel.getByRole("group", { name: "Experience 1" })).toBeVisible();
  await expect(
    panel.getByRole("group", { name: /^(Project|Certification|Language) 1$/ }),
  ).toHaveCount(0);
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Backend Developer \u00b7 Lisbon")).toBeVisible();
});

test("importing a resume with projects, certifications and languages fills all three in the draft", async ({
  context,
  openPanel,
}) => {
  const full = makeFullResume();
  const { panel } = await openImport(context, openPanel, [
    { content: makeImportReply(full, { leftOut: ["Interests: chess"] }), costUsd: 0.004 },
  ]);
  await panel.getByLabel("Or paste the text").fill(resumeToText(full));
  await panel.getByRole("button", { name: "Read resume" }).click();

  await expect(panel.getByText("Imported. Check every field, then save.")).toBeVisible();
  await expect(panel.getByText("Interests: chess")).toBeVisible();
  await expect(panel.getByText("Not found in your file")).toHaveCount(0);
  await expect(
    panel.getByRole("group", { name: "Project 1" }).getByLabel("Project name"),
  ).toHaveValue("Route Planner");
  await expect(
    panel.getByRole("group", { name: "Project 2" }).getByLabel("Project name"),
  ).toHaveValue("Invoice Bot");
  await expect(panel.getByRole("group", { name: "Project 1" }).getByLabel("Bullet 2")).toHaveValue(
    "Added a PostgreSQL cache that made repeated routes 5 times faster.",
  );
  await expect(
    panel.getByRole("group", { name: "Certification 1" }).getByLabel("Issuer"),
  ).toHaveValue("Amazon Web Services");
  await expect(
    panel.getByRole("group", { name: "Certification 2" }).getByLabel("Certification name"),
  ).toHaveValue("Professional Scrum Master I");
  await expect(panel.getByRole("group", { name: "Language 2" }).getByLabel("Level")).toHaveValue(
    "Native",
  );
  expect(await readStorage(panel, "local")).not.toHaveProperty("resumes");

  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByText("Backend Developer \u00b7 Lisbon")).toBeVisible();
  const stored = JSON.stringify(await readStorage(panel, "local"));
  for (const expected of ["Route Planner", "AWS Certified Developer - Associate", "Portuguese"]) {
    expect(stored).toContain(expected);
  }
  expect(stored).not.toContain("Interests: chess");
});
