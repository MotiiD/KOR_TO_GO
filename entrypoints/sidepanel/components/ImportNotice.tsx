import { formatCost, formatSeconds } from "../../../src/format";
import type { ImportDraft } from "./ImportResume";

// Above the form of an imported resume: what to check before saving.
export function ImportNotice({ draft }: { draft: ImportDraft }) {
  return (
    <div className="notice stack">
      <strong>Imported. Check every field, then save.</strong>
      <span className="muted">
        Read in <span className="mono">{formatSeconds(draft.ms)}</span> · Cost:{" "}
        <span className="mono">{formatCost(draft.costUsd)}</span>
      </span>
      {draft.warnings.map((warning) => (
        <p key={warning} className="error" role="alert">
          {warning}
        </p>
      ))}
      {draft.leftOut.length > 0 && (
        <>
          <strong>Left out: this resume has no place for it</strong>
          <ul>
            {draft.leftOut.map((line, i) => (
              <li key={`${i}-${line}`}>{line}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
