import { formatCost } from "../../../src/format";
import type { Run } from "../../../src/model";
import { displayState } from "../../../src/runState";
import { StateBadge } from "./StateBadge";

// Live progress of the run for this job, drawn from the run record the background keeps writing.
export function RunProgress({ run }: { run: Run }) {
  const state = displayState(run, undefined);
  return (
    <div className="card stack">
      <div className="row-between">
        <strong>{run.jobTitle}</strong>
        {state && <StateBadge label={state.label} tone={state.tone} />}
      </div>
      {run.rounds.length > 0 && (
        <ul className="mono">
          {run.rounds.map((round) => (
            <li key={round.round}>
              Round {round.round}: {round.score}/100
            </li>
          ))}
        </ul>
      )}
      <div>
        Cost: <span className="mono">{formatCost(run.costUsd)}</span>
      </div>
      {run.error && (
        <p className="error" role="alert">
          {run.error}
        </p>
      )}
    </div>
  );
}
