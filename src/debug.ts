import { formatCost, formatSeconds } from "./format";
import type { CallTrace, DebugEntry, ReadReport, Settings } from "./model";

const REPORT_REPLY_CHARS = 500;

// Records calls only while the debug switch is on, so a normal run writes nothing.
export function traceSink(
  settings: Settings,
  append: (entry: DebugEntry) => Promise<void>,
): ((trace: CallTrace) => void) | undefined {
  if (!settings.debug) return undefined;
  return (trace) => {
    // A failed write must never break the call that is being logged.
    append(trace).catch(() => undefined);
  };
}

function tokens(value: number | null): string {
  return value === null ? "?" : String(value);
}

export function callLine(call: CallTrace): string {
  const reasoning = call.reasoningTokens ? ` (${call.reasoningTokens} reasoning)` : "";
  return `${call.purpose} ${call.model} attempt ${call.attempt}: ${formatSeconds(call.ms)}, ${tokens(call.promptTokens)} in / ${tokens(call.completionTokens)} out${reasoning}, ${formatCost(call.costUsd)}, ${call.outcome}`;
}

function readLine(read: ReadReport): string {
  const probes = read.probes.map((p) => `${p.name} x${p.found} ${p.chars} chars`).join("; ");
  return `${read.url} adapter ${read.adapter ?? "none"}, script ${read.script}, waited ${read.waitedMs} ms, ${read.outcome}${probes ? ` [${probes}]` : ""}`;
}

// Plain text to paste into a chat. Raw replies are included only for calls that failed, and cut short.
export function debugReport(entries: DebugEntry[]): string {
  const lines = ["Resume Tailor debug report", ""];
  for (const entry of entries) {
    if (entry.kind === "call") {
      lines.push(`${entry.at} ${callLine(entry)}`);
      if (entry.outcome !== "ok") {
        lines.push(`  finish: ${entry.finishReason ?? "none"}; ${entry.detail}`);
        if (entry.reply !== "") lines.push(`  reply: ${entry.reply.slice(0, REPORT_REPLY_CHARS)}`);
      }
    } else {
      lines.push(`${entry.at} read ${readLine(entry)}`);
    }
  }
  return lines.join("\n");
}
