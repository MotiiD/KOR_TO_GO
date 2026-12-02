import { browser } from "wxt/browser";
import { ReadJobRequestSchema, type ReadJobReply } from "../messages";
import type { SiteAdapter } from "./types";

export const UNREADABLE_REASON = "Couldn't read this job.";

// The content script's whole job: answer "read-job" with what the adapter finds on this page.
export function serveJobReads(adapter: SiteAdapter): void {
  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!ReadJobRequestSchema.safeParse(message).success) return;
    const job = adapter.read(document, new URL(location.href));
    const reply: ReadJobReply = job ? { ok: true, job } : { ok: false, reason: UNREADABLE_REASON };
    sendResponse(reply);
  });
}
