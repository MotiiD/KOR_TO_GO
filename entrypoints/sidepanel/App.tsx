import { useState } from "react";
import { HistoryScreen } from "./screens/HistoryScreen";
import { JobScreen } from "./screens/JobScreen";
import { ResumesScreen } from "./screens/ResumesScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { TABS, type Tab } from "./tabs";

export function App() {
  const [tab, setTab] = useState<Tab>("Job");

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
        {tab === "Job" && <JobScreen goTo={setTab} />}
        {tab === "Resumes" && <ResumesScreen />}
        {tab === "History" && <HistoryScreen />}
        {tab === "Settings" && <SettingsScreen />}
      </main>
    </>
  );
}
