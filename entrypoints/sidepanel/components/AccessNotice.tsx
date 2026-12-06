import { useState } from "react";
import { requestAllSitesAccess } from "../../../src/access";
import type { JobPosting } from "../../../src/model";
import { useAllSitesAccess } from "../hooks/useAllSitesAccess";
import { PasteJobForm } from "./PasteJobForm";

// Chrome hides a tab's address from an extension that has no access to its site, so the panel can't tell what the page is.
export function AccessNotice({ onPasted }: { onPasted: (job: JobPosting) => void }) {
  const granted = useAllSitesAccess();
  const [denied, setDenied] = useState(false);

  if (granted === null) return null;
  if (granted) {
    return (
      <>
        <p>This page can&apos;t be read by an extension, such as a Chrome page.</p>
        <PasteJobForm tabUrl={null} onSubmit={onPasted} />
      </>
    );
  }
  return (
    <>
      <div className="notice stack">
        <strong>Resume Tailor can&apos;t see this page yet.</strong>
        <span className="muted">
          Allow it once to read job pages on any site. It reads a page only while this panel is open
          on it. Chrome's own pages, such as the new tab page, can't be read at all.
        </span>
        {denied && <span className="error">Access was not given.</span>}
        <div className="row">
          <button
            className="action"
            onClick={() => {
              requestAllSitesAccess().then(
                (given) => {
                  setDenied(!given);
                },
                () => {
                  setDenied(true);
                },
              );
            }}
          >
            Allow on all sites
          </button>
        </div>
      </div>
      <PasteJobForm tabUrl={null} onSubmit={onPasted} />
    </>
  );
}
