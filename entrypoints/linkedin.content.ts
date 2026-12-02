import { defineContentScript } from "wxt/utils/define-content-script";
import { linkedinAdapter } from "../src/sites/linkedin";
import { serveJobReads } from "../src/sites/serve";

export default defineContentScript({
  matches: ["https://www.linkedin.com/jobs/*"],
  main: () => {
    serveJobReads(linkedinAdapter);
  },
});
