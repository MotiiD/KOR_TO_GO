import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import type { ScriptPublicPath } from "wxt/utils/inject-script";
import type { ReadFailureCode } from "../../../src/messages";
import type { JobPosting } from "../../../src/model";
import { readJobFromTab } from "../../../src/readJob";
import { appendDebugEntry, getSettings } from "../../../src/storage";
import type { Site } from "../../../src/sites/types";
import type { ReadableTab } from "./useActiveJobTab";

// The script WXT builds for each site; injecting it is how a tab opened before the install gets one.
const SCRIPTS: Record<Site, ScriptPublicPath> = {
  linkedin: "/content-scripts/linkedin.js",
  greenhouse: "/content-scripts/greenhouse.js",
  lever: "/content-scripts/lever.js",
  generic: "/content-scripts/generic.js",
};

export type ReadState =
  | { status: "reading" }
  | { status: "ready"; job: JobPosting }
  | { status: "failed"; code: ReadFailureCode; reason: string; at: Date };

// attempt changes when the user asks to read again.
export function useJobRead(tab: ReadableTab, attempt: number): ReadState {
  const [state, setState] = useState<ReadState>({ status: "reading" });

  useEffect(() => {
    setState({ status: "reading" });
    let cancelled = false;
    void readJobFromTab(tab, {
      askTab: (tabId) => browser.tabs.sendMessage(tabId, { type: "read-job" }),
      injectScript: async (tabId, site) => {
        await browser.scripting.executeScript({ target: { tabId }, files: [SCRIPTS[site]] });
      },
      now: () => new Date(),
    }).then((result) => {
      // The debug write must never keep the answer from the screen.
      void getSettings()
        .then((settings) => (settings.debug ? appendDebugEntry(result.report) : undefined))
        .catch(() => undefined);
      if (cancelled) return;
      setState(
        result.ok
          ? { status: "ready", job: result.job }
          : { status: "failed", code: result.code, reason: result.reason, at: new Date() },
      );
    });
    return () => {
      cancelled = true;
    };
    // attempt is the retry counter: it has to re-run the read.
  }, [tab, attempt]);

  return state;
}
