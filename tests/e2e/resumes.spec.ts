import { expect, seedStorage, test } from "../helpers/extension";
import { makeProfile } from "../helpers/factories";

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
