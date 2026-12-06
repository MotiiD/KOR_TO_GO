import { browser } from "wxt/browser";
import { READ_DEBOUNCE_MS, READ_WAIT_MS } from "../config";
import { ReadJobRequestSchema, type ReadJobReply } from "../messages";
import { failureReason } from "../readFailure";
import type { ReadAttempt, SiteAdapter } from "./types";

// A single-page app draws the job after the URL changes, so a page that isn't readable yet is watched until it is, or the wait ends.
export function readWhenReady(
  adapter: SiteAdapter,
  doc: Document,
  url: URL,
  waitMs: number,
): Promise<{ attempt: ReadAttempt; waitedMs: number }> {
  const startedAt = Date.now();
  let attempt = adapter.read(doc, url);
  if (attempt.outcome === "read" || waitMs <= 0) {
    return Promise.resolve({ attempt, waitedMs: 0 });
  }

  return new Promise((resolve) => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      observer.disconnect();
      clearTimeout(pending);
      clearTimeout(deadline);
      resolve({ attempt, waitedMs: Date.now() - startedAt });
    };
    const check = () => {
      pending = undefined;
      attempt = adapter.read(doc, url);
      if (attempt.outcome === "read") done();
    };
    const observer = new MutationObserver(() => {
      pending ??= setTimeout(check, READ_DEBOUNCE_MS);
    });
    const deadline = setTimeout(done, waitMs);
    observer.observe(doc.documentElement, { childList: true, subtree: true, characterData: true });
  });
}

// The content script's whole job: answer "read-job" with what the adapter finds on this page.
export function serveJobReads(adapter: SiteAdapter): void {
  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!ReadJobRequestSchema.safeParse(message).success) return;
    void readWhenReady(adapter, document, new URL(location.href), READ_WAIT_MS).then(
      ({ attempt, waitedMs }) => {
        const read = {
          adapter: adapter.site,
          waitedMs,
          probes: attempt.probes,
          outcome: attempt.outcome,
        };
        const reply: ReadJobReply =
          attempt.outcome === "read"
            ? { ok: true, job: attempt.job, read }
            : {
                ok: false,
                code: attempt.outcome,
                reason: failureReason(attempt.outcome, attempt.title),
                read,
              };
        sendResponse(reply);
      },
    );
    // Keeps the message channel open for the async reply.
    return true;
  });
}
