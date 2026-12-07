import { formatCost, formatSeconds, scoreTone } from "../../../src/format";
import type { Run } from "../../../src/model";
import { displayState } from "../../../src/runState";
import { getSettings, watchSettings } from "../../../src/storage";
import { useStored } from "../hooks/useStored";
import { StateBadge } from "./StateBadge";

// Live progress of the run for this job, drawn from the run record the background keeps writing.
export function RunProgress({ run }: { run: Run }) {
  const state = displayState(run, undefined);
  const { value: settings } = useStored(getSettings, watchSettings);
  return (
    <div className="card stack">
      <div className="row-between">
        <strong>{run.jobTitle}</strong>
        {state && <StateBadge label={state.label} tone={state.tone} />}
      </div>
      {run.rounds.length > 0 && (
        <ul className="rounds mono">
          {run.rounds.map((round) => (
            <li key={round.round}>
              <span>
                Round {round.round}: {round.score}/100
                {settings?.debug && round.ms > 0 ? ` · ${formatSeconds(round.ms)}` : ""}
              </span>
              <span className={`bar ${scoreTone(round.score)}`} aria-hidden="true">
                <span style={{ width: `${round.score}%` }} />
              </span>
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
