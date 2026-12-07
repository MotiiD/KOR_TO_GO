import { useState } from "react";
import { getSettings, watchSettings } from "../../src/storage";
import type { JobPosting } from "../../src/model";
import { Icon } from "./components/Icon";
import { HistoryScreen } from "./screens/HistoryScreen";
import { JobScreen } from "./screens/JobScreen";
import { ResumesScreen } from "./screens/ResumesScreen";
import { DebugScreen } from "./screens/DebugScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { useStored } from "./hooks/useStored";
import { visibleTabs, type Tab } from "./tabs";

export function App() {
  const [tab, setTab] = useState<Tab>("Job");
  const { value: settings } = useStored(getSettings, watchSettings);
  const debug = settings?.debug ?? false;
  // A job opened from History, shown in the Job tab instead of the page the browser is on.
  const [openJob, setOpenJob] = useState<JobPosting | null>(null);

  return (
    <>
      <header className="header">
        <span className="logo">
          <Icon name="Logo" />
        </span>
        <div>
          <div className="header-title">Resume Tailor</div>
          <div className="header-sub">Honest resumes, scored to 80</div>
        </div>
      </header>
      <nav className="tabs" role="tablist">
        {visibleTabs(debug).map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            className="tab"
            onClick={() => {
              setTab(name);
            }}
          >
            <Icon name={name} />
            {name}
          </button>
        ))}
      </nav>
      <main className="screen">
        {tab === "Job" && (
          <JobScreen
            goTo={setTab}
            openJob={openJob}
            onCloseOpenJob={() => {
              setOpenJob(null);
            }}
          />
        )}
        {tab === "Resumes" && <ResumesScreen />}
        {tab === "History" && (
          <HistoryScreen
            onOpen={(job) => {
              setOpenJob(job);
              setTab("Job");
            }}
          />
        )}
        {tab === "Settings" && <SettingsScreen />}
        {tab === "Debug" && debug && <DebugScreen />}
      </main>
    </>
  );
}
