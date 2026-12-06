import type { BrowserContext, Page } from "@playwright/test";
import { expect, openJobTab, readStorage, routeLlm, seedStorage, test } from "../helpers/extension";
import {
  makeFrontendResume,
  makeProfile,
  makeResume,
  makeScoreReply,
  makeSettings,
  makeTailorReply,
} from "../helpers/factories";
import { createLlmStub, type StubStep } from "../helpers/llmStub";

const LEVER_URL = "https://jobs.lever.co/paperlane/0b1c2d3e-0000-4000-8000-000000000002";
const frontend = makeFrontendResume();
const KEY = "sk-or-test-key";

const tailorStep: StubStep = { content: makeTailorReply(frontend), costUsd: 0.002 };
const scoreStep = (score: number): StubStep => ({
  content: makeScoreReply(score, ["Add more detail"]),
  costUsd: 0.001,
  promptTokens: 1200,
  completionTokens: 80,
  reasoningTokens: 30,
});

async function openJobPanel(
  context: BrowserContext,
  openPanel: (tabId?: number) => Promise<Page>,
  debug: boolean,
): Promise<Page> {
  const { tabId } = await openJobTab(context, LEVER_URL, "lever-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, {
    settings: makeSettings({ apiKey: KEY, debug }),
    profile: makeProfile(),
    resumes: [makeResume(), frontend],
  });
  await panel.reload();
  await expect(panel.getByLabel("Base resume")).toHaveValue(frontend.id);
  return panel;
}

test("the Debug tab exists only while the debug switch is on", async ({ openPanel }) => {
  const panel = await openPanel();
  await expect(panel.getByRole("tab", { name: "Debug" })).toHaveCount(0);

  await panel.getByRole("tab", { name: "Settings" }).click();
  await panel.getByLabel("Debug mode").check();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("status")).toHaveText("Saved");
  await expect(panel.getByRole("tab", { name: "Debug" })).toBeVisible();

  await panel.getByLabel("Debug mode").uncheck();
  await panel.getByRole("button", { name: "Save" }).click();
  await expect(panel.getByRole("tab", { name: "Debug" })).toHaveCount(0);
});

test("a run with debug on fills the log, shows round timing and never logs the key", async ({
  context,
  openPanel,
}) => {
  const stub = createLlmStub([tailorStep, scoreStep(72), tailorStep, scoreStep(85)]);
  await routeLlm(context, stub, 200);
  const panel = await openJobPanel(context, openPanel, true);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText(/^Round 1: 72\/100 · \d/)).toBeVisible();
  await expect(panel.getByText("Target reached · 85/100")).toBeVisible();

  await panel.getByRole("tab", { name: "Debug" }).click();
  const rows = panel.locator("table").first().locator("tbody tr");
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText("scorer");
  await expect(rows.first()).toContainText("1200 / 80 (30)");
  await expect(rows.first()).toContainText("ok");

  const stored = JSON.stringify(await readStorage(panel, "local"));
  const log = JSON.stringify(
    (await panel.evaluate(() => chrome.storage.local.get("debugLog"))).debugLog,
  );
  expect(stored).toContain(KEY);
  expect(log).not.toContain(KEY);
  expect(log).not.toContain("Alex Rivera");

  await panel.getByRole("button", { name: "Clear log" }).click();
  await expect(panel.getByText("Nothing recorded yet")).toBeVisible();
});

test("a run with debug off records nothing and shows no timing", async ({ context, openPanel }) => {
  const stub = createLlmStub([tailorStep, scoreStep(85)]);
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel, false);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Target reached · 85/100")).toBeVisible();
  await expect(panel.getByText(/Round 1: 85\/100 · /)).toHaveCount(0);
  expect(await readStorage(panel, "local")).not.toHaveProperty("debugLog");
});

test("Copy report copies a plain text report", async ({ context, openPanel }) => {
  const stub = createLlmStub([tailorStep, scoreStep(85)]);
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel, true);
  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Target reached · 85/100")).toBeVisible();

  await panel.getByRole("tab", { name: "Debug" }).click();
  await panel.getByRole("button", { name: "Copy report" }).click();
  await expect(panel.getByRole("button", { name: "Copied" })).toBeVisible();
});
