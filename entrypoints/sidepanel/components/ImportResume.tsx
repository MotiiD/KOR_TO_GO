import { useState } from "react";
import { traceSink } from "../../../src/debug";
import { importResume, type ImportedResume } from "../../../src/importResume";
import { LlmError } from "../../../src/llm/openrouter";
import { readResumeSource, ResumeSourceError, type ResumeInput } from "../../../src/resumeSource";
import { appendDebugEntry, getSettings } from "../../../src/storage";
import { Field } from "./Field";
import { StateBadge } from "./StateBadge";

export interface ImportDraft extends ImportedResume {
  ms: number;
}

// Runs in the panel: it is one call that the user is watching, and closing the panel just cancels it.
// Pasted text wins over a file, so pasting after a file that could not be read always works.
async function readResume(file: File | null, pasted: string): Promise<ImportDraft> {
  const settings = await getSettings();
  if (settings.apiKey === "") {
    throw new ResumeSourceError("Add your OpenRouter API key in Settings");
  }
  const input: ResumeInput | null =
    pasted.trim() !== "" ? { kind: "text", text: pasted } : file && { kind: "file", file };
  if (!input) throw new ResumeSourceError("Choose a file or paste the text");
  const text = await readResumeSource(input);
  const startedAt = Date.now();
  const result = await importResume(text, settings.tailorModel, {
    apiKey: settings.apiKey,
    onCall: traceSink(settings, appendDebugEntry),
  });
  return { ...result, ms: Date.now() - startedAt };
}

function messageOf(e: unknown): string {
  if (e instanceof ResumeSourceError || e instanceof LlmError) return e.message;
  return "Couldn't read this resume";
}

export function ImportResume({
  onDraft,
  onCancel,
}: {
  onDraft: (draft: ImportDraft) => void;
  onCancel: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState("");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setReading(true);
    setError(null);
    readResume(file, pasted).then(
      (draft) => {
        setReading(false);
        onDraft(draft);
      },
      (e: unknown) => {
        setReading(false);
        setError(messageOf(e));
      },
    );
  };

  return (
    <div className="stack">
      <h2>Import a resume</h2>
      <p className="muted">
        Choose a PDF, a DOCX or a .txt file, or paste the text. You check the result before anything
        is saved. If you do both, the pasted text is used.
      </p>
      <label>
        Resume file
        <input
          type="file"
          accept=".pdf,.docx,.txt,.md"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
          }}
        />
      </label>
      <Field label="Or paste the text" multiline value={pasted} onChange={setPasted} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {reading && (
        <div className="row">
          <StateBadge label="Reading resume" tone="action" />
        </div>
      )}
      <div className="row">
        <button
          className="action"
          disabled={reading || (file === null && pasted.trim() === "")}
          onClick={start}
        >
          Read resume
        </button>
        <button className="plain" disabled={reading} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
