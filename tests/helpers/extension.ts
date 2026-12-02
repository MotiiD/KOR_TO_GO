import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test as base, type BrowserContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { LlmStub } from "./llmStub";

const EXTENSION_PATH = path.resolve(".output", "chrome-mv3");
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

interface Fixtures {
  context: BrowserContext;
  extensionId: string;
  openPanel: (tabId?: number) => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  context: async ({ playwright }, use) => {
    const userDataDir = mkdtempSync(path.join(tmpdir(), "resume-tailor-"));
    const context = await playwright.chromium.launchPersistentContext(userDataDir, {
      channel: "chromium",
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
    });
    await use(context);
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  },
  extensionId: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    await use(new URL(worker.url()).host);
  },
  openPanel: async ({ context, extensionId }, use) => {
    await use(async (tabId) => {
      const page = await context.newPage();
      const query = tabId === undefined ? "" : `?tabId=${tabId}`;
      await page.goto(`chrome-extension://${extensionId}/sidepanel.html${query}`);
      return page;
    });
  },
});

export { expect } from "@playwright/test";

// Serves a saved job page at the real url, so the content script runs on it as it would live.
export async function openJobTab(
  context: BrowserContext,
  url: string,
  fixture: string,
): Promise<{ page: Page; tabId: number }> {
  const html = readFileSync(path.resolve("tests", "fixtures", "pages", fixture), "utf8");
  await context.route(url, (route) => route.fulfill({ contentType: "text/html", body: html }));
  const page = await context.newPage();
  await page.goto(url);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const { origin, pathname } = new URL(url);
  const tabId = await worker.evaluate(
    async (pattern) => (await chrome.tabs.query({ url: pattern }))[0]?.id,
    `${origin}${pathname}*`,
  );
  if (tabId === undefined) throw new Error(`No tab for ${url}`);
  return { page, tabId };
}

export async function seedStorage(page: Page, data: Record<string, unknown>): Promise<void> {
  await page.evaluate((items) => chrome.storage.local.set(items), data);
}

export async function readStorage(page: Page, area: "local" | "sync"): Promise<unknown> {
  return page.evaluate((name) => chrome.storage[name].get(), area);
}

// delayMs lets a test see the in-between states of a run before the next reply arrives.
export async function routeLlm(context: BrowserContext, stub: LlmStub, delayMs = 0): Promise<void> {
  await context.route(OPENROUTER_URL, async (route) => {
    const result = stub.respond(route.request().postDataJSON());
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({
      status: result.status,
      contentType: "application/json",
      body: JSON.stringify(result.body),
    });
  });
}
