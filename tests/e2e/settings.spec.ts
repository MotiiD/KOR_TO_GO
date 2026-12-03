import { expect, readStorage, test } from "../helpers/extension";

test("the same model for both is refused and nothing is saved", async ({ openPanel }) => {
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Settings" }).click();
  await panel.getByLabel("Tailor model").fill("same/model");
  await panel.getByLabel("Scorer model").fill("same/model");
  await panel.getByRole("button", { name: "Save" }).click();

  await expect(panel.getByRole("status")).toHaveText(
    "The tailor and the scorer must be different models",
  );
  expect(await readStorage(panel, "local")).toEqual({});
});

test("settings and profile persist after a reload and never reach storage.sync", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  const consoleLines: string[] = [];
  panel.on("console", (message) => consoleLines.push(message.text()));
  await panel.getByRole("tab", { name: "Settings" }).click();

  const key = panel.getByLabel("OpenRouter API key");
  await expect(key).toHaveAttribute("type", "password");
  await expect(panel.getByLabel("Tailor model")).toHaveValue("openai/gpt-4.1-mini");

  await panel.getByLabel("Full name").fill("Alex Rivera");
  await panel.getByLabel("Cities I'm willing to work in").fill("Berlin\nLisbon");
  await panel.getByLabel("Open to relocation").check();
  await key.fill("sk-or-test-key");
  await expect(panel.getByLabel("Resume file format")).toHaveValue("docx");
  await panel.getByLabel("Resume file format").selectOption("pdf");
  await panel.getByLabel("Tailor model").fill("tailor/model");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("status")).toHaveText("Saved");

  await panel.reload();
  await panel.getByRole("tab", { name: "Settings" }).click();
  await expect(panel.getByLabel("OpenRouter API key")).toHaveValue("sk-or-test-key");
  await expect(panel.getByLabel("Tailor model")).toHaveValue("tailor/model");
  await expect(panel.getByLabel("Resume file format")).toHaveValue("pdf");
  await expect(panel.getByLabel("Full name")).toHaveValue("Alex Rivera");
  await expect(panel.getByLabel("Cities I'm willing to work in")).toHaveValue("Berlin\nLisbon");
  await expect(panel.getByLabel("Open to relocation")).toBeChecked();

  expect(await readStorage(panel, "sync")).toEqual({});
  expect(consoleLines.join("\n")).not.toContain("sk-or-test-key");
});
