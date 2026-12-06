import { useMemo, useState } from "react";
import type { JobPosting, Resume } from "../../../src/model";
import { pickBaseResume } from "../../../src/pick";
import { StateBadge } from "./StateBadge";

export interface ReadyControls {
  onTailor: (job: JobPosting, resumeId: string) => void;
  error: string | null;
}

export function ReadyJob({
  job,
  resumes,
  controls,
}: {
  job: JobPosting;
  resumes: Resume[];
  controls: ReadyControls;
}) {
  const pick = useMemo(() => pickBaseResume(job, resumes), [job, resumes]);
  const [chosenId, setChosenId] = useState<string | null>(null);
  if (!pick) return null;
  const resumeId = chosenId ?? pick.resumeId;

  return (
    <div className="card stack">
      <div className="row-between">
        <strong>{job.title}</strong>
        <StateBadge label="Ready" tone="neutral" />
      </div>
      <div>
        {job.company}
        {job.location && ` · ${job.location}`}
      </div>
      <label>
        Base resume
        <select
          value={resumeId}
          onChange={(e) => {
            setChosenId(e.target.value);
          }}
        >
          {resumes.map((resume) => (
            <option key={resume.id} value={resume.id}>
              {resume.label}
            </option>
          ))}
        </select>
      </label>
      {chosenId === null || chosenId === pick.resumeId ? (
        <span className="muted">{pick.reason}</span>
      ) : (
        <span className="muted">You switched from the suggested resume.</span>
      )}
      {controls.error && (
        <p className="error" role="alert">
          {controls.error}
        </p>
      )}
      <div className="row">
        <button
          className="action"
          onClick={() => {
            controls.onTailor(job, resumeId);
          }}
        >
          Tailor
        </button>
      </div>
    </div>
  );
}
