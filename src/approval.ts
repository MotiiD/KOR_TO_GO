import type { Flag, HistoryRecord, Resume } from "./model";

export function setFlag(
  record: HistoryRecord,
  flagId: string,
  status: Flag["status"],
): HistoryRecord {
  return {
    ...record,
    flags: record.flags.map((flag) => (flag.id === flagId ? { ...flag, status } : flag)),
  };
}

export function pendingCount(record: HistoryRecord): number {
  return record.flags.filter((flag) => flag.status === "pending").length;
}

export function removedCount(record: HistoryRecord): number {
  return record.flags.filter((flag) => flag.status === "removed").length;
}

// The final resume without the skills Matvey removed.
export function appliedResume(record: HistoryRecord): Resume {
  const removed = new Set(
    record.flags.filter((flag) => flag.status === "removed").map((flag) => flag.skill),
  );
  return {
    ...record.finalResume,
    skills: record.finalResume.skills.filter((skill) => !removed.has(skill)),
  };
}

// Rule 4 lives here: no resume for the PDF while any added skill is still waiting for approval.
export function resumeForPdf(record: HistoryRecord): Resume | null {
  return pendingCount(record) > 0 ? null : appliedResume(record);
}
