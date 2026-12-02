import { defineContentScript } from "wxt/utils/define-content-script";
import { greenhouseAdapter } from "../src/sites/greenhouse";
import { serveJobReads } from "../src/sites/serve";

export default defineContentScript({
  matches: ["https://boards.greenhouse.io/*", "https://job-boards.greenhouse.io/*"],
  main: () => {
    serveJobReads(greenhouseAdapter);
  },
});
