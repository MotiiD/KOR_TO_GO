import { defineConfig } from "wxt";

export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Resume Tailor",
    description: "Tailors your resume to a job and scores it like a screening bot.",
    permissions: ["sidePanel", "storage", "scripting"],
    host_permissions: [
      "https://www.linkedin.com/*",
      "https://*.greenhouse.io/*",
      "https://jobs.lever.co/*",
      "https://openrouter.ai/*",
    ],
    action: { default_title: "Resume Tailor" },
  },
});
