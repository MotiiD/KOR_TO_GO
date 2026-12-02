import { useState } from "react";
import type { JobPosting } from "../../src/model";
import { HistoryScreen } from "./screens/HistoryScreen";
import { JobScreen } from "./screens/JobScreen";
import { ResumesScreen } from "./screens/ResumesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { TABS, type Tab } from "./tabs";

export function App() {
  const [tab, setTab] = useState<Tab>("Job");
  // A job opened from History, shown in the Job tab instead of the page the browser is on.
  const [openJob, setOpenJob] = useState<JobPosting | null>(null);

  return (
    <>
      <header className="header">Resume Tailor</header>
      <nav className="tabs" role="tablist">
        {TABS.map((name) => (
          <button
            key={name}
            role="tab"
            aria-selected={tab === name}
            className="tab"
            onClick={() => {
              setTab(name);
            }}
          >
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
      </main>
    </>
  );
}
