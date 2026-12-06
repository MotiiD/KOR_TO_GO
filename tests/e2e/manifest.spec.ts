import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { z } from "zod";

const OUTPUT = path.resolve(".output", "chrome-mv3");

const Manifest = z.object({
  permissions: z.array(z.string()),
  host_permissions: z.array(z.string()),
  optional_host_permissions: z.array(z.string()),
  content_scripts: z.array(z.object({ matches: z.array(z.string()), js: z.array(z.string()) })),
});
const manifest = Manifest.parse(
  JSON.parse(readFileSync(path.join(OUTPUT, "manifest.json"), "utf8")),
);

test("the three sites stay required, and every https site is only optional", () => {
  expect(manifest.permissions).toEqual(
    expect.arrayContaining(["sidePanel", "storage", "scripting"]),
  );
  expect(manifest.host_permissions).toEqual([
    "https://www.linkedin.com/*",
    "https://*.greenhouse.io/*",
    "https://jobs.lever.co/*",
    "https://openrouter.ai/*",
  ]);
  expect(manifest.optional_host_permissions).toEqual(["https://*/*"]);
});

test("the generic reader is built but registered on no page", () => {
  expect(existsSync(path.join(OUTPUT, "content-scripts", "generic.js"))).toBe(true);
  const registered = manifest.content_scripts.flatMap((script) => script.js);
  expect(registered).not.toContain("content-scripts/generic.js");
  expect(manifest.content_scripts.flatMap((script) => script.matches)).not.toContain("https://*/*");
});
