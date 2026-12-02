import { defineConfig } from "vite";

// Builds scripts/live.ts for plain Node. Vite is needed because the prompts are .txt files imported with ?raw.
export default defineConfig({
  build: {
    ssr: "scripts/live.ts",
    outDir: ".output/live",
    emptyOutDir: true,
    target: "node22",
    rolldownOptions: { output: { entryFileNames: "live.mjs" } },
  },
});
