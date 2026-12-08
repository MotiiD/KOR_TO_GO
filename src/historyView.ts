import { z } from "zod";
import { HistoryStatusSchema, type HistoryRecord } from "./model";

export const StatusFilterSchema = z.enum(["all", ...HistoryStatusSchema.options]);
export type StatusFilter = z.infer<typeof StatusFilterSchema>;

export interface HistoryFilter {
  query: string;
  status: StatusFilter;
}

export const NO_FILTER: HistoryFilter = { query: "", status: "all" };

// Every word of the query must appear in the company, the job title or the name of the resume used.
export function filterHistory(records: HistoryRecord[], filter: HistoryFilter): HistoryRecord[] {
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
  return records.filter((record) => {
    if (filter.status !== "all" && record.status !== filter.status) return false;
    const text =
      `${record.job.company} ${record.job.title} ${record.baseResume.label}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export interface HistorySummary {
  jobs: number;
  averageScore: number | null;
  totalCostUsd: number;
}

export function summarizeHistory(records: HistoryRecord[]): HistorySummary {
  const totalScore = records.reduce((sum, record) => sum + record.score, 0);
  return {
    jobs: records.length,
    averageScore: records.length === 0 ? null : Math.round(totalScore / records.length),
    totalCostUsd: records.reduce((sum, record) => sum + record.costUsd, 0),
  };
}
