import { useEffect, useMemo, useState, type ReactNode } from "react";
import { browser } from "wxt/browser";
import { ReadJobReplySchema, StartRunReplySchema } from "../../../src/messages";
import { isActiveStatus, type JobPosting, type Resume } from "../../../src/model";
import { pickBaseResume } from "../../../src/pick";
import { adapterFor } from "../../../src/sites";
import { UNREADABLE_REASON } from "../../../src/sites/serve";
import type { SiteAdapter } from "../../../src/sites/types";
import {
  findHistoryByUrl,
  getHistory,
  getResumes,
  getRun,
  getSettings,
  watchHistory,
  watchResumes,
  watchRun,
  watchSettings,
} from "../../../src/storage";
import { PasteJobForm } from "../components/PasteJobForm";
import { ResultView } from "../components/ResultView";
import { RunProgress } from "../components/RunProgress";
import { StateBadge } from "../components/StateBadge";
import { useActiveJobTab, type ActiveTab } from "../hooks/useActiveJobTab";
import { useStored } from "../hooks/useStored";
import type { Tab } from "../tabs";

type ReadState =
  | { status: "reading" }
  | { status: "ready"; job: JobPosting }
  | { status: "failed"; reason: string };

interface ReadyControls {
  onTailor: (job: JobPosting, resumeId: string) => void;
  error: string | null;
}

function ReadyJob({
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

function useJobRead(tab: ActiveTab, attempt: number): ReadState {
  const [state, setState] = useState<ReadState>({ status: "reading" });

  useEffect(() => {
    setState({ status: "reading" });
    let cancelled = false;
    const finish = (next: ReadState) => {
      if (!cancelled) setState(next);
    };
    browser.tabs.sendMessage(tab.id, { type: "read-job" }).then(
      (reply: unknown) => {
        const parsed = ReadJobReplySchema.safeParse(reply);
        if (!parsed.success) finish({ status: "failed", reason: UNREADABLE_REASON });
        else if (parsed.data.ok) finish({ status: "ready", job: parsed.data.job });
        else finish({ status: "failed", reason: parsed.data.reason });
      },
      () => {
        finish({ status: "failed", reason: UNREADABLE_REASON });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [tab.id, tab.url.href, attempt]);

  return state;
}

function SiteReady({
  tab,
  resumes,
  controls,
}: {
  tab: ActiveTab;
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
        <p className="error">{read.reason} Reload the page, or paste the job text.</p>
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

// Decides what the job's panel shows: a run in progress, the saved result, or the ready-to-tailor state.
function JobPane({
  url,
  renderReady,
}: {
  url: string;
  renderReady: (c: ReadyControls) => ReactNode;
}) {
  const { value: history, error: historyError } = useStored(getHistory, watchHistory);
  const { value: run, error: runError } = useStored(getRun, watchRun);
  const [again, setAgain] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const onTailor = (job: JobPosting, resumeId: string) => {
    setStarting(true);
    setStartError(null);
    browser.runtime
      .sendMessage({ type: "start-run", job, resumeId })
      .then(
        (reply: unknown) => {
          const parsed = StartRunReplySchema.safeParse(reply);
          if (!parsed.success) setStartError("Couldn't start the run");
          else if (parsed.data.ok) setAgain(false);
          else setStartError(parsed.data.error);
        },
        () => {
          setStartError("Couldn't start the run");
        },
      )
      .finally(() => {
        setStarting(false);
      });
  };

  const error = historyError ?? runError;
  if (error) return <p className="error">{error}</p>;
  if (!history || run === undefined) return <p className="muted">Loading</p>;

  const myRun = run?.jobUrl === url ? run : null;
  const active = myRun !== null && isActiveStatus(myRun.status);
  if (active) return <RunProgress run={myRun} />;
  if (starting) {
    return (
      <div className="row">
        <StateBadge label="Starting" tone="action" />
      </div>
    );
  }

  const record = findHistoryByUrl(history, url);
  // A run that ended without replacing the saved result (failed early, cost limit) still has to be shown.
  const unsaved = myRun && (!record || Date.parse(myRun.startedAt) > Date.parse(record.date));
  if (record && !again) {
    return (
      <>
        {unsaved && <RunProgress run={myRun} />}
        <ResultView
          record={record}
          onTailorAgain={() => {
            setAgain(true);
          }}
        />
      </>
    );
  }
  return (
    <>
      {unsaved && <RunProgress run={myRun} />}
      {renderReady({ onTailor, error: startError })}
    </>
  );
}

function SiteJob({
  tab,
  adapter,
  resumes,
}: {
  tab: ActiveTab;
  adapter: SiteAdapter;
  resumes: Resume[];
}) {
  return (
    <JobPane
      url={adapter.canonicalUrl(tab.url)}
      renderReady={(controls) => <SiteReady tab={tab} resumes={resumes} controls={controls} />}
    />
  );
}

function JobFlow({ job, resumes }: { job: JobPosting; resumes: Resume[] }) {
  return (
    <JobPane
      url={job.url}
      renderReady={(controls) => <ReadyJob job={job} resumes={resumes} controls={controls} />}
    />
  );
}

function OtherPage({ tabUrl, resumes }: { tabUrl: URL | null; resumes: Resume[] }) {
  const [pasted, setPasted] = useState<JobPosting | null>(null);
  if (pasted) return <JobFlow job={pasted} resumes={resumes} />;
  return (
    <>
      <p>This page isn&apos;t a LinkedIn, Greenhouse or Lever job.</p>
      <PasteJobForm tabUrl={tabUrl} onSubmit={setPasted} />
    </>
  );
}

function JobContent({ tab, resumes }: { tab: ActiveTab | null; resumes: Resume[] }) {
  const adapter = tab && adapterFor(tab.url);
  if (tab && adapter) return <SiteJob tab={tab} adapter={adapter} resumes={resumes} />;
  return <OtherPage tabUrl={tab?.url ?? null} resumes={resumes} />;
}

interface JobScreenProps {
  goTo: (tab: Tab) => void;
  openJob: JobPosting | null;
  onCloseOpenJob: () => void;
}

export function JobScreen({ goTo, openJob, onCloseOpenJob }: JobScreenProps) {
  const { value: settings, error: settingsError } = useStored(getSettings, watchSettings);
  const { value: resumes, error: resumesError } = useStored(getResumes, watchResumes);
  const tab = useActiveJobTab();

  const error = settingsError ?? resumesError;
  if (error) return <p className="error">{error}</p>;
  if (!settings || !resumes) return <p className="muted">Loading</p>;

  const missingKey = settings.apiKey === "";
  const missingResume = resumes.length === 0;
  if (missingKey || missingResume) {
    return (
      <div className="notice stack">
        <strong>Set up first</strong>
        {missingKey && (
          <div className="row-between">
            <span>Add your OpenRouter API key.</span>
            <button
              className="plain"
              onClick={() => {
                goTo("Settings");
              }}
            >
              Open Settings
            </button>
          </div>
        )}
        {missingResume && (
          <div className="row-between">
            <span>Create a base resume.</span>
            <button
              className="plain"
              onClick={() => {
                goTo("Resumes");
              }}
            >
              Open Resumes
            </button>
          </div>
        )}
      </div>
    );
  }

  if (openJob) {
    return (
      <>
        <div className="row">
          <button className="plain" onClick={onCloseOpenJob}>
            Back to this page
          </button>
        </div>
        <JobFlow key={openJob.url} job={openJob} resumes={resumes} />
      </>
    );
  }
  return <JobContent key={tab?.url.href ?? "none"} tab={tab} resumes={resumes} />;
}
