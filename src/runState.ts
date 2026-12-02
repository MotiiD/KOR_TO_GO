import { MAX_ROUNDS } from "./config";
import { pendingCount } from "./approval";
import type { HistoryRecord, Outcome, Run } from "./model";

export type Tone = "pass" | "close" | "low" | "action" | "neutral";

export interface Display {
  label: string;
  tone: Tone;
}

export function outcomeDisplay(outcome: Outcome): Display {
  switch (outcome) {
    case "target-reached":
      return { label: "Target reached", tone: "pass" };
    case "best-of-rounds":
      return { label: `Best of ${MAX_ROUNDS} rounds`, tone: "close" };
    case "cost-limit":
      return { label: "Cost limit reached", tone: "close" };
    case "failed":
      return { label: "Failed", tone: "low" };
  }
}

// The state badge: what is happening, or what the finished version needs next.
export function displayState(run: Run | null, record: HistoryRecord | undefined): Display | null {
  const status = run?.status;
  if (run && (status === "tailoring" || status === "scoring")) {
    const scored = status === "scoring" && run.rounds.find((r) => r.round === run.round);
    const step = scored ? `${scored.score}/100` : status;
    return { label: `Round ${run.round} of ${MAX_ROUNDS}: ${step}`, tone: "action" };
  }
  if (record) {
    const pending = pendingCount(record);
    if (pending === 0) return { label: "PDF ready", tone: "pass" };
    const label =
      pending === 1 ? "1 skill needs your approval" : `${pending} skills need your approval`;
    return { label, tone: "close" };
  }
  return status && status !== "tailoring" && status !== "scoring" ? outcomeDisplay(status) : null;
}
