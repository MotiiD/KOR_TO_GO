import { useState } from "react";
import type { JobPosting, Resume } from "../../../src/model";
import { useJobRead } from "../hooks/useJobRead";
import type { ReadableTab } from "../hooks/useActiveJobTab";
import { PasteJobForm } from "./PasteJobForm";
import { ReadyJob, type ReadyControls } from "./ReadyJob";
import { StateBadge } from "./StateBadge";

function clock(date: Date): string {
  return date.toLocaleTimeString("en-GB");
}

// Reads the job on a page of a known site, and shows why when it can't.
export function SiteReady({
  tab,
  resumes,
  controls,
}: {
  tab: ReadableTab;
  resumes: Resume[];
  controls: ReadyControls;
}) {
  const [attempt, setAttempt] = useState(0);
  const [pasted, setPasted] = useState<JobPosting | null>(null);
  const read = useJobRead(tab, attempt);

  if (pasted) return <ReadyJob job={pasted} resumes={resumes} controls={controls} />;
  if (read.status === "reading") {
    return (
      <div className="row">
        <StateBadge label="Reading job" tone="action" />
      </div>
    );
  }
  const readAgain = (
    <div className="row">
      <button
        className="plain"
        onClick={() => {
          setAttempt(attempt + 1);
        }}
      >
        Read again
      </button>
    </div>
  );
  if (read.status === "failed") {
    return (
      <>
        <p className="error" role="alert">
          {attempt > 0 && `Tried again at ${clock(read.at)}: `}
          {read.reason}
        </p>
        {readAgain}
        <PasteJobForm tabUrl={tab.url} onSubmit={setPasted} />
      </>
    );
  }
  return (
    <>
      <ReadyJob job={read.job} resumes={resumes} controls={controls} />
      {readAgain}
    </>
  );
}
