import { describe, expect, it, vi } from "vitest";
import type { ReadJobReply } from "../../src/messages";
import { readJobFromTab, type ReadDeps } from "../../src/readJob";
import { failureReason } from "../../src/readFailure";
import { makeJob } from "../helpers/factories";

const TAB = {
  id: 7,
  url: new URL("https://jobs.lever.co/acme-example/0b1c2d3e-0000-4000-8000-000000000001?utm=x"),
};
const NOW = new Date("2026-12-06T10:00:00Z");
const PROBES = [{ name: "h2", found: 1, chars: 12 }];

const good: ReadJobReply = {
  ok: true,
  job: makeJob(),
  read: { adapter: "lever", waitedMs: 120, probes: PROBES, outcome: "read" },
};
const empty: ReadJobReply = {
  ok: false,
  code: "empty",
  reason: failureReason("empty"),
  read: { adapter: "lever", waitedMs: 4000, probes: PROBES, outcome: "empty" },
};

function deps(replies: unknown[], inject: ReadDeps["injectScript"] = vi.fn()) {
  const queue = [...replies];
  const askTab = vi.fn(() => {
    const next = queue.shift();
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  return { askTab, injectScript: inject, now: () => NOW } satisfies ReadDeps;
}

describe("readJobFromTab", () => {
  it("returns the job and a report when the page's script answers", async () => {
    const d = deps([good]);
    const result = await readJobFromTab(TAB, d);
    expect(result).toMatchObject({ ok: true, job: makeJob() });
    expect(result.report).toEqual({
      kind: "read",
      at: NOW.toISOString(),
      // The path only: a query string can hold what the user typed.
      url: "https://jobs.lever.co/acme-example/0b1c2d3e-0000-4000-8000-000000000001",
      adapter: "lever",
      script: "answered",
      waitedMs: 120,
      probes: PROBES,
      outcome: "read",
    });
    expect(d.injectScript).not.toHaveBeenCalled();
  });

  it("passes on a failure from the page with its code and reason", async () => {
    const result = await readJobFromTab(TAB, deps([empty]));
    expect(result).toMatchObject({ ok: false, code: "empty", reason: failureReason("empty") });
    expect(result.report).toMatchObject({ script: "answered", outcome: "empty", waitedMs: 4000 });
  });

  it("injects the site's script when nothing listens, then asks again", async () => {
    const inject = vi.fn(() => Promise.resolve());
    const d = deps([new Error("Receiving end does not exist."), good], inject);
    const result = await readJobFromTab(TAB, d);
    expect(result.ok).toBe(true);
    expect(result.report.script).toBe("injected");
    expect(inject).toHaveBeenCalledWith(7, "lever");
    expect(d.askTab).toHaveBeenCalledTimes(2);
  });

  it("treats a reply that does not parse as no answer", async () => {
    const inject = vi.fn(() => Promise.resolve());
    const result = await readJobFromTab(TAB, deps([{ nonsense: true }, good], inject));
    expect(result.report.script).toBe("injected");
    expect(inject).toHaveBeenCalledOnce();
  });

  it("says missing when injection fails", async () => {
    const inject = vi.fn(() => Promise.reject(new Error("Cannot access")));
    const d = deps([new Error("no receiver")], inject);
    const result = await readJobFromTab(TAB, d);
    expect(result).toMatchObject({ ok: false, code: "missing", reason: failureReason("missing") });
    expect(result.report).toMatchObject({ script: "missing", adapter: "lever", probes: [] });
    expect(d.askTab).toHaveBeenCalledOnce();
  });

  it("says missing when the injected script still does not answer", async () => {
    const d = deps([new Error("a"), new Error("b")]);
    const result = await readJobFromTab(TAB, d);
    expect(result).toMatchObject({ ok: false, code: "missing" });
    expect(d.askTab).toHaveBeenCalledTimes(2);
  });

  it("says not-a-job without asking when no adapter knows the page", async () => {
    const d = deps([]);
    const result = await readJobFromTab(
      { id: 1, url: new URL("https://example.com/careers/1") },
      d,
    );
    expect(result).toMatchObject({ ok: false, code: "not-a-job" });
    expect(result.report.adapter).toBeNull();
    expect(d.askTab).not.toHaveBeenCalled();
  });
});

describe("failureReason", () => {
  it("names a different cause for each code", () => {
    const reasons = (["empty", "too-short", "not-a-job", "missing"] as const).map((code) =>
      failureReason(code, "Data Engineer"),
    );
    expect(new Set(reasons).size).toBe(4);
    expect(failureReason("too-short", "Data Engineer")).toContain('Found "Data Engineer"');
    expect(failureReason("missing")).toContain("Reload it");
  });
});
