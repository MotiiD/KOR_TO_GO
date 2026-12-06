import { browser } from "wxt/browser";
import { z } from "zod";
import { DEBUG_LOG_MAX } from "./config";
import {
  DebugEntrySchema,
  defaultSettings,
  emptyProfile,
  FlagSchema,
  HistoryRecordSchema,
  ProfileSchema,
  ResumeSchema,
  RunSchema,
  SettingsSchema,
  type DebugEntry,
  type Flag,
  type HistoryRecord,
  type HistoryStatus,
  type Profile,
  type Resume,
  type Run,
  type Settings,
} from "./model";

interface StoredRecord<T> {
  key: string;
  schema: z.ZodType<T>;
  fallback: T;
}

const resumesRecord: StoredRecord<Resume[]> = {
  key: "resumes",
  schema: z.array(ResumeSchema),
  fallback: [],
};
const profileRecord: StoredRecord<Profile> = {
  key: "profile",
  schema: ProfileSchema,
  fallback: emptyProfile,
};
const settingsRecord: StoredRecord<Settings> = {
  key: "settings",
  schema: SettingsSchema,
  fallback: defaultSettings,
};
const historyRecord: StoredRecord<HistoryRecord[]> = {
  key: "history",
  schema: z.array(HistoryRecordSchema),
  fallback: [],
};
const runRecord: StoredRecord<Run | null> = {
  key: "run",
  schema: RunSchema.nullable(),
  fallback: null,
};

const debugLogRecord: StoredRecord<DebugEntry[]> = {
  key: "debugLog",
  schema: z.array(DebugEntrySchema),
  fallback: [],
};

function parseStored<T>(record: StoredRecord<T>, value: unknown): T {
  if (value === undefined) return structuredClone(record.fallback);
  const parsed = record.schema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Stored "${record.key}" is malformed: ${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}

async function read<T>(record: StoredRecord<T>): Promise<T> {
  const stored = await browser.storage.local.get(record.key);
  return parseStored(record, stored[record.key]);
}

async function write<T>(record: StoredRecord<T>, value: T): Promise<void> {
  await browser.storage.local.set({ [record.key]: value });
}

function watch<T>(record: StoredRecord<T>, onChange: (value: T) => void): () => void {
  const listener = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== "local" || !(record.key in changes)) return;
    onChange(parseStored(record, changes[record.key]?.newValue));
  };
  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}

export const getResumes = () => read(resumesRecord);
export const watchResumes = (onChange: (resumes: Resume[]) => void) =>
  watch(resumesRecord, onChange);

export async function saveResume(resume: Resume): Promise<void> {
  const valid = ResumeSchema.parse(resume);
  const resumes = await getResumes();
  const index = resumes.findIndex((r) => r.id === valid.id);
  if (index === -1) resumes.push(valid);
  else resumes[index] = valid;
  await write(resumesRecord, resumes);
}

export async function deleteResume(id: string): Promise<void> {
  const resumes = await getResumes();
  await write(
    resumesRecord,
    resumes.filter((r) => r.id !== id),
  );
}

export const getProfile = () => read(profileRecord);
export const watchProfile = (onChange: (profile: Profile) => void) =>
  watch(profileRecord, onChange);
export async function saveProfile(profile: Profile): Promise<void> {
  await write(profileRecord, ProfileSchema.parse(profile));
}

export const getSettings = () => read(settingsRecord);
export const watchSettings = (onChange: (settings: Settings) => void) =>
  watch(settingsRecord, onChange);

export async function saveSettings(settings: Settings): Promise<void> {
  const parsed = SettingsSchema.safeParse(settings);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "Invalid settings");
  await write(settingsRecord, parsed.data);
}

export const getHistory = () => read(historyRecord);
export const watchHistory = (onChange: (history: HistoryRecord[]) => void) =>
  watch(historyRecord, onChange);

export function findHistoryByUrl(history: HistoryRecord[], url: string): HistoryRecord | undefined {
  return history.find((r) => r.url === url);
}

export async function saveHistoryRecord(record: HistoryRecord): Promise<void> {
  const valid = HistoryRecordSchema.parse(record);
  const history = await getHistory();
  await write(historyRecord, [valid, ...history.filter((r) => r.url !== valid.url)]);
}

async function updateHistoryRecord(
  url: string,
  update: (record: HistoryRecord) => HistoryRecord,
): Promise<void> {
  const history = await getHistory();
  await write(
    historyRecord,
    history.map((r) => (r.url === url ? update(r) : r)),
  );
}

export const setHistoryStatus = (url: string, status: HistoryStatus) =>
  updateHistoryRecord(url, (r) => ({ ...r, status }));

export const updateFlags = (url: string, flags: Flag[]) =>
  updateHistoryRecord(url, (r) => ({ ...r, flags: z.array(FlagSchema).parse(flags) }));

export const getRun = () => read(runRecord);
export const watchRun = (onChange: (run: Run | null) => void) => watch(runRecord, onChange);
export async function saveRun(run: Run | null): Promise<void> {
  await write(runRecord, RunSchema.nullable().parse(run));
}

// Newest first and capped, so the log can't grow without end. Appends run one after another, because attempts that fail at once would
// otherwise read the same log and overwrite each other. The background and the panel can still race, which a debug log tolerates.
export const getDebugLog = () => read(debugLogRecord);
export const watchDebugLog = (onChange: (log: DebugEntry[]) => void) =>
  watch(debugLogRecord, onChange);

let appends: Promise<unknown> = Promise.resolve();

export function appendDebugEntry(entry: DebugEntry): Promise<void> {
  const next = appends.then(async () => {
    const log = await getDebugLog();
    await write(debugLogRecord, [DebugEntrySchema.parse(entry), ...log].slice(0, DEBUG_LOG_MAX));
  });
  appends = next.catch(() => undefined);
  return next;
}
export async function clearDebugLog(): Promise<void> {
  await write(debugLogRecord, []);
}
