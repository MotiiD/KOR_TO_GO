import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60_000,
  // A failed page read answers after the content script's 4 s wait, so the default 5 s leaves too little room.
  expect: { timeout: 15_000 },
  reporter: "list",
});
