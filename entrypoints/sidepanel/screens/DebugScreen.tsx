import { useState } from "react";
import { callLine, debugReport } from "../../../src/debug";
import { formatCost, formatSeconds } from "../../../src/format";
import type { CallTrace, ReadReport } from "../../../src/model";
import { clearDebugLog, getDebugLog, watchDebugLog } from "../../../src/storage";
import { useStored } from "../hooks/useStored";

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB");
}

function CallRow({ call }: { call: CallTrace }) {
  return (
    <tr>
      <td className="mono">{clock(call.at)}</td>
      <td>{call.purpose}</td>
      <td className="mono">{call.model}</td>
      <td className="mono">{call.attempt}</td>
      <td className="mono">{formatSeconds(call.ms)}</td>
      <td className="mono">
        {call.promptTokens ?? "?"} / {call.completionTokens ?? "?"}
        {call.reasoningTokens ? ` (${call.reasoningTokens})` : ""}
      </td>
      <td className="mono">{formatCost(call.costUsd)}</td>
      <td className={call.outcome === "ok" ? undefined : "error"} title={callLine(call)}>
        {call.outcome}
      </td>
    </tr>
  );
}

function ReadRow({ read }: { read: ReadReport }) {
  return (
    <tr>
      <td className="mono">{clock(read.at)}</td>
      <td>{read.adapter ?? "none"}</td>
      <td>{read.script}</td>
      <td className="mono">{read.waitedMs} ms</td>
      <td className={read.outcome === "read" ? undefined : "error"}>{read.outcome}</td>
      <td className="mono">
        {read.probes.map((probe) => `${probe.name} x${probe.found} (${probe.chars})`).join(", ")}
      </td>
    </tr>
  );
}

export function DebugScreen() {
  const { value: log, error } = useStored(getDebugLog, watchDebugLog);
  const [copied, setCopied] = useState(false);

  if (error) return <p className="error">{error}</p>;
  if (!log) return <p className="muted">Loading</p>;

  const calls = log.filter((entry) => entry.kind === "call");
  const reads = log.filter((entry) => entry.kind === "read");

  return (
    <>
      <div className="row-between">
        <h2>Debug</h2>
        <div className="row">
          <button
            className="plain"
            onClick={() => {
              void clearDebugLog();
            }}
          >
            Clear log
          </button>
          <button
            className="action"
            onClick={() => {
              void navigator.clipboard.writeText(debugReport(log)).then(() => {
                setCopied(true);
              });
            }}
          >
            {copied ? "Copied" : "Copy report"}
          </button>
        </div>
      </div>
      {log.length === 0 && (
        <p className="muted">Nothing recorded yet. Run a job to fill the log.</p>
      )}
      {calls.length > 0 && (
        <>
          <h3>Model calls</h3>
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>For</th>
                <th>Model</th>
                <th>#</th>
                <th>Took</th>
                <th>Tokens in / out</th>
                <th>Cost</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((call) => (
                <CallRow key={`${call.at}-${call.purpose}-${call.attempt}`} call={call} />
              ))}
            </tbody>
          </table>
        </>
      )}
      {reads.length > 0 && (
        <>
          <h3>Page reads</h3>
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Site</th>
                <th>Script</th>
                <th>Waited</th>
                <th>Result</th>
                <th>Probes</th>
              </tr>
            </thead>
            <tbody>
              {reads.map((read) => (
                <ReadRow key={`${read.at}-${read.url}`} read={read} />
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  );
}
