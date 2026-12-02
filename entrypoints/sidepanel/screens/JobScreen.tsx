import { useEffect, useMemo, useState } from "react";
import { browser } from "wxt/browser";
import { formatDate, scoreTone } from "../../../src/format";
import { ReadJobReplySchema } from "../../../src/messages";
import type { HistoryRecord, JobPosting, Resume } from "../../../src/model";
import { pickBaseResume } from "../../../src/pick";
import { adapterFor } from "../../../src/sites";
import { UNREADABLE_REASON } from "../../../src/sites/serve";
import type { SiteAdapter } from "../../../src/sites/types";
import {
  getHistory,
  getResumes,
  getSettings,
  watchHistory,
  watchResumes,
  watchSettings,
} from "../../../src/storage";
import { PasteJobForm } from "../components/PasteJobForm";
import { StateBadge } from "../components/StateBadge";
import { useActiveJobTab, type ActiveTab } from "../hooks/useActiveJobTab";
import { useStored } from "../hooks/useStored";
import type { Tab } from "../tabs";

type ReadState =
  | { status: "reading" }
  | { status: "ready"; job: JobPosting }
  | { status: "failed"; reason: string };

function ReadyJob({ job, resumes }: { job: JobPosting; resumes: Resume[] }) {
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
    </div>
  );
}

function KnownJob({ record, onTailorAgain }: { record: HistoryRecord; onTailorAgain: () => void }) {
  return (
    <div className="card stack">
      <div className="row-between">
        <strong>{record.job.title}</strong>
        <StateBadge label={`${record.score}/100`} tone={scoreTone(record.score)} />
      </div>
      <div>{record.job.company}</div>
      <div className="muted">
        {formatDate(record.date)} · {record.status}
      </div>
      <div className="row">
        <button className="action" onClick={onTailorAgain}>
          Tailor again
        </button>
      </div>
    </div>
  );
}

function useJobRead(tab: ActiveTab, enabled: boolean, attempt: number): ReadState {
  const [state, setState] = useState<ReadState>({ status: "reading" });

  useEffect(() => {
    if (!enabled) return;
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
  }, [tab.id, tab.url.href, enabled, attempt]);

  return state;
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
  const { value: history, error } = useStored(getHistory, watchHistory);
  const [tailorAgain, setTailorAgain] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pasted, setPasted] = useState<JobPosting | null>(null);

  const known = history?.find((record) => record.url === adapter.canonicalUrl(tab.url));
  const showKnown = known !== undefined && !tailorAgain;
  const read = useJobRead(tab, history !== undefined && !showKnown, attempt);

  if (error) return <p className="error">{error}</p>;
  if (!history) return <p className="muted">Loading</p>;
  if (showKnown) {
    return (
      <KnownJob
        record={known}
        onTailorAgain={() => {
          setTailorAgain(true);
        }}
      />
    );
  }
  if (pasted) return <ReadyJob job={pasted} resumes={resumes} />;
  if (read.status === "reading") {
    return (
      <div className="row">
        <StateBadge label="Reading job" tone="action" />
      </div>
    );
  }
  if (read.status === "failed") {
    return (
      <>
        <p className="error">{read.reason} Reload the page, or paste the job text.</p>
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
        <PasteJobForm tabUrl={tab.url} onSubmit={setPasted} />
      </>
    );
  }
  return (
    <>
      <ReadyJob job={read.job} resumes={resumes} />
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
    </>
  );
}

function OtherPage({ tabUrl, resumes }: { tabUrl: URL | null; resumes: Resume[] }) {
  const [pasted, setPasted] = useState<JobPosting | null>(null);
  if (pasted) return <ReadyJob job={pasted} resumes={resumes} />;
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
}

export function JobScreen({ goTo }: JobScreenProps) {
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

  return <JobContent key={tab?.url.href ?? "none"} tab={tab} resumes={resumes} />;
}
