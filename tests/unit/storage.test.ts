import { browser } from "wxt/browser";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEBUG_LOG_MAX, SAME_MODELS_MESSAGE } from "../../src/config";
import type { DebugEntry, HistoryRecord, Run } from "../../src/model";
import {
  appendDebugEntry,
  clearDebugLog,
  deleteResume,
  findHistoryByUrl,
  getDebugLog,
  getHistory,
  getProfile,
  getResumes,
  getRun,
  getSettings,
  saveHistoryRecord,
  saveProfile,
  saveResume,
  saveRun,
  saveSettings,
  setHistoryStatus,
  updateFlags,
  watchDebugLog,
  watchRun,
} from "../../src/storage";
import {
  makeHistoryRecord,
  makeJob,
  makeProfile,
  makeResume,
  makeSettings,
  withoutSections,
} from "../helpers/factories";

function makeRecord(url: string): HistoryRecord {
  return makeHistoryRecord({
    url,
    job: makeJob({ url }),
    flags: [{ id: "f1", skill: "PostgreSQL", closeTo: "MySQL", status: "pending" }],
  });
}

function makeRun(): Run {
  return {
    id: "run-1",
    jobUrl: "https://example.com/job",
    jobTitle: "Backend Developer",
    resumeId: "resume-backend",
    startedAt: "2026-12-02T10:00:00Z",
    status: "tailoring",
    round: 1,
    costUsd: 0,
    rounds: [],
    error: null,
  };
}

describe("storage", () => {
  beforeEach(async () => {
    fakeBrowser.reset();
    await browser.storage.local.clear();
  });

  it("returns defaults for missing keys", async () => {
    expect(await getResumes()).toEqual([]);
    expect((await getProfile()).willingCities).toEqual([]);
    expect((await getSettings()).apiKey).toBe("");
    expect(await getHistory()).toEqual([]);
    expect(await getRun()).toBeNull();
  });

  it("loads a stored resume that has none of the newer sections", async () => {
    await browser.storage.local.set({ resumes: [withoutSections(makeResume())] });
    const [loaded] = await getResumes();
    expect(loaded?.id).toBe("resume-backend");
    expect(loaded?.projects).toEqual([]);
    expect(loaded?.certifications).toEqual([]);
    expect(loaded?.languages).toEqual([]);
  });

  it("loads a stored history record whose resumes have none of the newer sections", async () => {
    const record = makeHistoryRecord();
    await browser.storage.local.set({
      history: [
        {
          ...record,
          baseResume: withoutSections(record.baseResume),
          finalResume: withoutSections(record.finalResume),
        },
      ],
    });
    const [loaded] = await getHistory();
    expect(loaded?.finalResume.projects).toEqual([]);
    expect(loaded?.baseResume.languages).toEqual([]);
  });

  it("round-trips each record", async () => {
    const resume = makeResume();
    await saveResume(resume);
    expect(await getResumes()).toEqual([resume]);

    const profile = makeProfile();
    await saveProfile(profile);
    expect(await getProfile()).toEqual(profile);

    const settings = makeSettings();
    await saveSettings(settings);
    expect(await getSettings()).toEqual(settings);

    const record = makeRecord("https://example.com/a");
    await saveHistoryRecord(record);
    expect(await getHistory()).toEqual([record]);

    const run = makeRun();
    await saveRun(run);
    expect(await getRun()).toEqual(run);
    await saveRun(null);
    expect(await getRun()).toBeNull();
  });

  it("replaces a resume by id and keeps the others when deleting", async () => {
    const first = makeResume({ id: "r1", label: "One" });
    const second = makeResume({ id: "r2", label: "Two" });
    await saveResume(first);
    await saveResume(second);
    await saveResume({ ...first, label: "One edited" });
    expect((await getResumes()).map((r) => r.label)).toEqual(["One edited", "Two"]);

    await deleteResume("r1");
    expect((await getResumes()).map((r) => r.id)).toEqual(["r2"]);
  });

  it("keeps the order of willing cities", async () => {
    await saveProfile(makeProfile({ willingCities: ["Tel Aviv", "Berlin", "Lisbon"] }));
    expect((await getProfile()).willingCities).toEqual(["Tel Aviv", "Berlin", "Lisbon"]);
  });

  it("throws a clear error for a malformed stored value", async () => {
    await browser.storage.local.set({ resumes: [{ id: "broken" }] });
    await expect(getResumes()).rejects.toThrow(/Stored "resumes" is malformed/);
  });

  it("refuses to save the same model for both", async () => {
    await expect(
      saveSettings(makeSettings({ tailorModel: "a/b", scorerModel: "a/b" })),
    ).rejects.toThrow(SAME_MODELS_MESSAGE);
    expect((await getSettings()).apiKey).toBe("");
  });

  it("rejects instead of throwing when a save gets an invalid value", async () => {
    await expect(saveRun({ ...makeRun(), round: 1.5 })).rejects.toThrow();
  });

  it("reads settings saved before the file format existed with the docx default", async () => {
    await browser.storage.local.set({
      settings: { apiKey: "k", tailorModel: "a/b", scorerModel: "c/d" },
    });
    expect((await getSettings()).outputFormat).toBe("docx");
  });

  it("never writes to storage.sync", async () => {
    await saveSettings(makeSettings());
    expect(await browser.storage.sync.get()).toEqual({});
  });

  it("finds history by url, puts newest first and replaces by url", async () => {
    await saveHistoryRecord(makeRecord("https://example.com/a"));
    await saveHistoryRecord(makeRecord("https://example.com/b"));
    expect((await getHistory()).map((r) => r.url)).toEqual([
      "https://example.com/b",
      "https://example.com/a",
    ]);
    expect(findHistoryByUrl(await getHistory(), "https://example.com/a")).toBeDefined();
    expect(findHistoryByUrl(await getHistory(), "https://example.com/none")).toBeUndefined();

    await saveHistoryRecord({ ...makeRecord("https://example.com/a"), score: 90 });
    const history = await getHistory();
    expect(history.map((r) => r.url)).toEqual(["https://example.com/a", "https://example.com/b"]);
    expect(history[0]?.score).toBe(90);
  });

  it("sets the history status and the flags", async () => {
    await saveHistoryRecord(makeRecord("https://example.com/a"));
    await setHistoryStatus("https://example.com/a", "applied");
    await updateFlags("https://example.com/a", [
      { id: "f1", skill: "PostgreSQL", closeTo: "MySQL", status: "approved" },
    ]);
    const record = findHistoryByUrl(await getHistory(), "https://example.com/a");
    expect(record?.status).toBe("applied");
    expect(record?.flags[0]?.status).toBe("approved");
  });

  it("fires watchRun on change and stops after unsubscribing", async () => {
    const seen = vi.fn();
    const stop = watchRun(seen);
    await saveRun(makeRun());
    expect(seen).toHaveBeenCalledWith(makeRun());
    stop();
    await saveRun(null);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  describe("debug log", () => {
    const entry = (i: number): DebugEntry => ({
      kind: "read",
      at: `2026-12-06T10:00:${String(i % 60).padStart(2, "0")}Z`,
      url: `https://example.com/${i}`,
      adapter: null,
      script: "answered",
      waitedMs: 0,
      probes: [],
      outcome: "read",
    });

    it("is empty at first, keeps the newest first and caps at 50", async () => {
      expect(await getDebugLog()).toEqual([]);
      for (let i = 0; i < 60; i++) await appendDebugEntry(entry(i));
      const log = await getDebugLog();
      expect(log).toHaveLength(DEBUG_LOG_MAX);
      expect(log[0]).toEqual(entry(59));
      expect(log.at(-1)).toEqual(entry(10));
    });

    it("keeps every entry when appends are not awaited one by one", async () => {
      await Promise.all(Array.from({ length: 10 }, (_, i) => appendDebugEntry(entry(i))));
      const log = await getDebugLog();
      expect(log).toHaveLength(10);
      expect(new Set(log.map((e) => e.kind === "read" && e.url)).size).toBe(10);
    });

    it("clears and notifies watchers", async () => {
      const seen = vi.fn();
      const stop = watchDebugLog(seen);
      await appendDebugEntry(entry(1));
      await clearDebugLog();
      expect(await getDebugLog()).toEqual([]);
      expect(seen).toHaveBeenLastCalledWith([]);
      stop();
    });
  });
});
