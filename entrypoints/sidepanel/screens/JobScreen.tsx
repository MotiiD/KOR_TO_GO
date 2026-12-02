import { getResumes, getSettings, watchResumes, watchSettings } from "../../../src/storage";
import { useStored } from "../hooks/useStored";
import type { Tab } from "../tabs";

interface JobScreenProps {
  goTo: (tab: Tab) => void;
}

export function JobScreen({ goTo }: JobScreenProps) {
  const { value: settings, error: settingsError } = useStored(getSettings, watchSettings);
  const { value: resumes, error: resumesError } = useStored(getResumes, watchResumes);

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

  return <p className="muted">Open a job on LinkedIn, Greenhouse or Lever.</p>;
}
