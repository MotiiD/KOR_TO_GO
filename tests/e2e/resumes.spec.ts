import type { BrowserContext, Page } from "@playwright/test";
import { buildDocx } from "../../src/docx";
import { buildPdf } from "../../src/pdf";
import { resumeToText } from "../../src/resumeText";
import { expect, readStorage, routeLlm, seedStorage, test } from "../helpers/extension";
import { makeImportReply, makeProfile, makeResume, makeSettings } from "../helpers/factories";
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
