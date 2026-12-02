import { defineContentScript } from "wxt/utils/define-content-script";
import { leverAdapter } from "../src/sites/lever";
import { serveJobReads } from "../src/sites/serve";

export default defineContentScript({
  matches: ["https://jobs.lever.co/*"],
  main: () => {
    serveJobReads(leverAdapter);
  },
});
