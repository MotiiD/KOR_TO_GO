import { useMemo, useState, type ReactNode } from "react";
import { browser } from "wxt/browser";
import { StartRunReplySchema } from "../../../src/messages";
import { isActiveStatus, type JobPosting, type Resume } from "../../../src/model";
import { adapterFor } from "../../../src/sites";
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
import { AccessNotice } from "../components/AccessNotice";
import { PasteJobForm } from "../components/PasteJobForm";
import { ResultView } from "../components/ResultView";
import { ReadyJob, type ReadyControls } from "../components/ReadyJob";
import { RunProgress } from "../components/RunProgress";
import { SiteReady } from "../components/SiteReady";
import { StateBadge } from "../components/StateBadge";
import { useActiveJobTab, type ActiveTab, type ReadableTab } from "../hooks/useActiveJobTab";
import { useStored } from "../hooks/useStored";
import type { Tab } from "../tabs";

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
  tab: ReadableTab;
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
      <p>This page isn&apos;t one Resume Tailor can read. Only https pages are.</p>
      <PasteJobForm tabUrl={tabUrl} onSubmit={setPasted} />
    </>
  );
}

function HiddenPage({ resumes }: { resumes: Resume[] }) {
  const [pasted, setPasted] = useState<JobPosting | null>(null);
  if (pasted) return <JobFlow job={pasted} resumes={resumes} />;
  return <AccessNotice onPasted={setPasted} />;
}

function JobContent({ tab, resumes }: { tab: ActiveTab | null; resumes: Resume[] }) {
  // Stable between renders, because a new object would make the page be read again.
  const readable = useMemo<ReadableTab | null>(
    () => (tab?.url ? { id: tab.id, url: tab.url } : null),
    [tab],
  );
  if (tab && tab.url === null) return <HiddenPage resumes={resumes} />;
  const adapter = readable && adapterFor(readable.url);
  if (readable && adapter) return <SiteJob tab={readable} adapter={adapter} resumes={resumes} />;
  return <OtherPage tabUrl={readable?.url ?? null} resumes={resumes} />;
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
  return <JobContent key={tab?.url?.href ?? tab?.id ?? "none"} tab={tab} resumes={resumes} />;
}
