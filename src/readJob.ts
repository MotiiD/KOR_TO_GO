import { ReadJobReplySchema, type ReadFailureCode, type ReadJobReply } from "./messages";
import type { JobPosting, ReadReport } from "./model";
import { failureReason } from "./readFailure";
import { adapterFor } from "./sites";
import type { Site } from "./sites/types";

// The browser calls, passed in so tests don't need Chrome.
export interface ReadDeps {
  // Asks the tab's content script to read; rejects when no script is listening.
  askTab: (tabId: number) => Promise<unknown>;
  injectScript: (tabId: number, site: Site) => Promise<void>;
  now: () => Date;
}

export type ReadResult =
  | { ok: true; job: JobPosting; report: ReadReport }
  | { ok: false; code: ReadFailureCode; reason: string; report: ReadReport };

// Asks the page. A tab opened before the extension was installed has no content script, so that case injects one and asks again.
export async function readJobFromTab(
  tab: { id: number; url: URL },
  deps: ReadDeps,
): Promise<ReadResult> {
  const adapter = adapterFor(tab.url);
  // The path only: the query of a search page can hold what the user typed.
  const shownUrl = `${tab.url.origin}${tab.url.pathname}`;
  const base = { kind: "read", at: deps.now().toISOString(), url: shownUrl } as const;

  const failure = (
    code: ReadFailureCode,
    script: ReadReport["script"],
    title = "",
  ): ReadResult => ({
    ok: false,
    code,
    reason: failureReason(code, title),
    report: {
      ...base,
      adapter: adapter?.site ?? null,
      script,
      waitedMs: 0,
      probes: [],
      outcome: code === "missing" ? "empty" : code,
    },
  });

  if (!adapter) return failure("not-a-job", "missing");

  const ask = async (): Promise<ReadJobReply | null> => {
    try {
      const parsed = ReadJobReplySchema.safeParse(await deps.askTab(tab.id));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  };

  let script: ReadReport["script"] = "answered";
  let reply = await ask();
  if (!reply) {
    try {
      await deps.injectScript(tab.id, adapter.site);
    } catch {
      return failure("missing", "missing");
    }
    script = "injected";
    reply = await ask();
    if (!reply) return failure("missing", "missing");
  }

  const report: ReadReport = { ...base, script, ...reply.read };
  if (reply.ok) return { ok: true, job: reply.job, report };
  return { ok: false, code: reply.code, reason: reply.reason, report };
}
