import { describe, expect, it } from "vitest";
import {
  appliedResume,
  pendingCount,
  removedCount,
  resumeForDownload,
  setFlag,
} from "../../src/approval";
import type { Flag } from "../../src/model";
import { makeHistoryRecord, makeResume } from "../helpers/factories";

const flags: Flag[] = [
  { id: "f1", skill: "PostgreSQL", closeTo: "MySQL", status: "pending" },
  { id: "f2", skill: "Vue", closeTo: "React", status: "pending" },
];
const record = makeHistoryRecord({
  flags,
  finalResume: makeResume({ skills: ["TypeScript", "PostgreSQL", "Vue", "MySQL"] }),
});

describe("approval", () => {
  it("approving and removing update only that flag", () => {
    const approved = setFlag(record, "f1", "approved");
    expect(approved.flags.map((f) => f.status)).toEqual(["approved", "pending"]);
    const removed = setFlag(approved, "f2", "removed");
    expect(removed.flags.map((f) => f.status)).toEqual(["approved", "removed"]);
    expect(record.flags.map((f) => f.status)).toEqual(["pending", "pending"]);
  });

  it("counts pending and removed flags", () => {
    expect(pendingCount(record)).toBe(2);
    expect(removedCount(record)).toBe(0);
    const after = setFlag(setFlag(record, "f1", "approved"), "f2", "removed");
    expect(pendingCount(after)).toBe(0);
    expect(removedCount(after)).toBe(1);
  });

  it("gives no resume for the file while one flag is pending", () => {
    expect(resumeForDownload(setFlag(record, "f1", "approved"))).toBeNull();
    expect(resumeForDownload(record)).toBeNull();
  });

  it("drops removed skills and keeps approved ones once nothing is pending", () => {
    const done = setFlag(setFlag(record, "f1", "approved"), "f2", "removed");
    expect(resumeForDownload(done)?.skills).toEqual(["TypeScript", "PostgreSQL", "MySQL"]);
  });

  it("gives the resume as is when there are no flags", () => {
    const plain = makeHistoryRecord();
    expect(resumeForDownload(plain)).toEqual(plain.finalResume);
    expect(appliedResume(record).skills).toEqual(["TypeScript", "PostgreSQL", "Vue", "MySQL"]);
  });
});
