import { useState } from "react";
import {
  appliedResume,
  pendingCount,
  removedCount,
  resumeForPdf,
  setFlag,
} from "../../../src/approval";
import { listChanges, summarizeChanges } from "../../../src/changes";
import { formatCost, formatDate } from "../../../src/format";
import type { Flag, HistoryRecord } from "../../../src/model";
import { buildPdf, pdfFileName } from "../../../src/pdf";
import { displayState, outcomeDisplay } from "../../../src/runState";
import { updateFlags } from "../../../src/storage";
import { downloadFile } from "../download";
import { ResumeCompare } from "./ResumeCompare";
import { StateBadge } from "./StateBadge";

interface ResultViewProps {
  record: HistoryRecord;
  onTailorAgain: () => void;
}

function FlagRow({ record, flag }: { record: HistoryRecord; flag: Flag }) {
  const choose = (status: Flag["status"]) => {
    void updateFlags(record.url, setFlag(record, flag.id, status).flags);
  };
  return (
    <div className="row-between">
      <span>
        <strong>{flag.skill}</strong> (close to {flag.closeTo})
      </span>
      <span className="row">
        {flag.status === "pending" ? (
          <StateBadge label="Needs your approval" tone="close" />
        ) : (
          <span>{flag.status === "approved" ? "Approved" : "Removed"}</span>
        )}
        <button
          className="plain"
          onClick={() => {
            choose("approved");
          }}
        >
          Approve
        </button>
        <button
          className="plain"
          onClick={() => {
            choose("removed");
          }}
        >
          Remove
        </button>
      </span>
    </div>
  );
}

export function ResultView({ record, onTailorAgain }: ResultViewProps) {
  const outcome = outcomeDisplay(record.outcome);
  const state = displayState(null, record);
  const tailored = appliedResume(record);
  const changes = summarizeChanges(listChanges(record.baseResume, tailored));
  const removed = removedCount(record);
  const pending = pendingCount(record);
  const pdfResume = resumeForPdf(record);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const download = async () => {
    if (!pdfResume) return;
    try {
      const bytes = await buildPdf(pdfResume);
      downloadFile(
        bytes,
        pdfFileName(pdfResume.contact.fullName, record.job.title),
        "application/pdf",
      );
    } catch (e) {
      setPdfError(e instanceof Error ? e.message : "Couldn't make the PDF");
    }
  };

  return (
    <div className="stack">
      <div className="card stack">
        <strong>{record.job.title}</strong>
        <div>
          {record.job.company}
          {record.job.location && ` · ${record.job.location}`}
        </div>
        <div className="row">
          <StateBadge label={`${outcome.label} · ${record.score}/100`} tone={outcome.tone} />
          {state && <StateBadge label={state.label} tone={state.tone} />}
        </div>
        <div className="muted">
          {formatDate(record.date)} · {record.status} · Cost:{" "}
          <span className="mono">{formatCost(record.costUsd)}</span>
        </div>
        {record.error && (
          <p className="error" role="alert">
            Stopped early: {record.error}
          </p>
        )}
        {removed > 0 && (
          <p>{`Scored before you removed ${removed} skill${removed === 1 ? "" : "s"}`}</p>
        )}
        {pdfError && (
          <p className="error" role="alert">
            {pdfError}
          </p>
        )}
        <div className="row">
          {pdfResume && (
            <button
              className="action"
              onClick={() => {
                void download();
              }}
            >
              Download PDF
            </button>
          )}
          <button className={pdfResume ? "plain" : "action"} onClick={onTailorAgain}>
            Tailor again
          </button>
        </div>
      </div>

      {record.flags.length > 0 && (
        <div className="card stack">
          <h3>{pending > 0 ? "Skills to approve" : "Added skills"}</h3>
          {record.flags.map((flag) => (
            <FlagRow key={flag.id} record={record} flag={flag} />
          ))}
        </div>
      )}

      <div className="card stack">
        <h3>Changes</h3>
        {changes.length === 0 ? (
          <span className="muted">No changes from the base resume.</span>
        ) : (
          <ul>
            {changes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </div>

      {record.gaps.length > 0 && (
        <div className="card stack">
          <h3>Remaining gaps</h3>
          <ul>
            {record.gaps.map((gap) => (
              <li key={gap}>{gap}</li>
            ))}
          </ul>
        </div>
      )}

      {record.reverts.length > 0 && (
        <div className="card stack">
          <h3>The guard reverted</h3>
          <ul>
            {record.reverts.map((revert) => (
              <li key={revert}>{revert}</li>
            ))}
          </ul>
        </div>
      )}

      <ResumeCompare base={record.baseResume} tailored={tailored} />
    </div>
  );
}
