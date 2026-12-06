import { defineContentScript } from "wxt/utils/define-content-script";
import { genericAdapter } from "../src/sites/generic";
import { serveJobReads } from "../src/sites/serve";

// Registered at runtime: built, but on no page until the panel injects it, so nothing runs on its own.
export default defineContentScript({
  registration: "runtime",
  // No match patterns: injection is by tab id, and a pattern here would be added to the required host permissions.
  matches: [],
  main: () => {
    serveJobReads(genericAdapter);
  },
});
