import { expect, readStorage, routeModelList, seedStorage, test } from "../helpers/extension";
import { makeSettings } from "../helpers/factories";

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
  await expect(panel.getByLabel("Tailor model")).toHaveValue("google/gemini-3.5-flash-lite");

  await panel.getByLabel("Full name").fill("Alex Rivera");
  await panel.getByLabel("Cities I'm willing to work in").fill("Berlin\nLisbon");
  await panel.getByLabel("Open to relocation").check();
  await key.fill("sk-or-test-key");
  await expect(panel.getByLabel("Resume file format")).toHaveValue("docx");
  await panel.getByLabel("Resume file format").selectOption("pdf");
  await panel.getByLabel("Tailor model").fill("tailor/model");
  await panel.getByRole("button", { name: "Save" }).click();
  // "tailor/model" is not in the saved model list, so the save carries a warning.
  await expect(panel.getByRole("status")).toHaveText(/^Saved/);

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

test("the model fields suggest models that support structured output, with prices", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Settings" }).click();

  const options = panel.locator("#model-options option");
  await expect(options).toHaveCount(4);
  await expect(options.first()).toHaveAttribute("value", "anthropic/claude-haiku-5.5");
  await expect(options.first()).toHaveText("$0.10 in / $0.50 out per 1M tokens");
  await expect(
    panel.locator('#model-options option[value="example/no-structured-output"]'),
  ).toHaveCount(0);
  await expect(panel.getByLabel("Tailor model")).toHaveAttribute("list", "model-options");
});

test("a model that is not in the list still saves, with a warning", async ({ openPanel }) => {
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Settings" }).click();
  await expect(panel.locator("#model-options option")).toHaveCount(4);

  await panel.getByLabel("Tailor model").fill("brand-new/model");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("status")).toHaveText(
    "Saved. Not in OpenRouter's list of models with structured output: brand-new/model",
  );
  expect(await readStorage(panel, "local")).toMatchObject({
    settings: { tailorModel: "brand-new/model" },
  });
});

test("when the model list can't be loaded the fields are plain inputs, Save works and the next visit retries", async ({
  context,
  openPanel,
}) => {
  await routeModelList(context, "down");
  const failed = context.waitForEvent("requestfailed", {
    predicate: (request) => request.url().endsWith("/api/v1/models"),
  });
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Settings" }).click();
  await failed;

  await expect(panel.locator("#model-options option")).toHaveCount(0);
  await panel.getByLabel("Tailor model").fill("typed/model");
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("status")).toHaveText("Saved");

  await routeModelList(context, "ok");
  await panel.getByRole("tab", { name: "Job" }).click();
  await panel.getByRole("tab", { name: "Settings" }).click();
  await expect(panel.locator("#model-options option")).toHaveCount(4);
});
test("Use recommended models puts both defaults back", async ({ openPanel }) => {
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Settings" }).click();
  await panel.getByLabel("Tailor model").fill("tailor/model");
  await panel.getByLabel("Scorer model").fill("scorer/model");

  await panel.getByRole("button", { name: "Use recommended models" }).click();
  await expect(panel.getByLabel("Tailor model")).toHaveValue("google/gemini-3.5-flash-lite");
  await expect(panel.getByLabel("Scorer model")).toHaveValue("google/gemini-3.1-flash-lite");
});

test("Settings shows that reading any site is not allowed yet, with the button to allow it", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Settings" }).click();
  await expect(panel.getByText("Read job pages on any site")).toBeVisible();
  await expect(panel.getByText(/^Not allowed\./)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Allow on all sites" })).toBeVisible();
  await expect(panel.getByRole("button", { name: "Stop allowing" })).toHaveCount(0);
});

test("with access allowed, Settings says so and Stop allowing removes the permission", async ({
  context,
  openPanel,
}) => {
  // Chrome's own permission dialog can't be clicked from a test, so the three permission calls are replaced in the panel page.
  await context.addInitScript(() => {
    if (location.protocol !== "chrome-extension:") return;
    const calls: unknown[] = [];
    Object.defineProperty(window, "permissionCalls", { value: calls });
    chrome.permissions.contains = () => Promise.resolve(true);
    chrome.permissions.remove = (query) => {
      calls.push(query);
      return Promise.resolve(true);
    };
  });
  const panel = await openPanel();
  await panel.getByRole("tab", { name: "Settings" }).click();

  await expect(panel.getByText(/^Allowed\./)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Allow on all sites" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Stop allowing" }).click();
  await expect
    .poll(() => panel.evaluate(() => JSON.stringify(Reflect.get(window, "permissionCalls"))))
    .toBe(JSON.stringify([{ origins: ["https://*/*"] }]));
});

test("a saved model that OpenRouter no longer lists is flagged, and the recommended models clear it", async ({
  openPanel,
}) => {
  const panel = await openPanel();
  await seedStorage(panel, {
    settings: makeSettings({
      tailorModel: "openai/gpt-4.1-mini",
      scorerModel: "google/gemini-2.5-flash",
    }),
  });
  await panel.reload();
  await panel.getByRole("tab", { name: "Settings" }).click();

  await expect(
    panel.getByText(
      /Not in OpenRouter's list of models with structured output: google\/gemini-2\.5-flash\./,
    ),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Use recommended models" }).click();
  await expect(panel.getByText(/Not in OpenRouter's list/)).toHaveCount(0);
});
