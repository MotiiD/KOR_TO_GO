import { useState } from "react";
import type { JobPosting } from "../../../src/model";
import { buildPastedJob } from "../../../src/sites/pasted";
import { Field } from "./Field";

interface PasteJobFormProps {
  tabUrl: URL | null;
  onSubmit: (job: JobPosting) => void;
}

export function PasteJobForm({ tabUrl, onSubmit }: PasteJobFormProps) {
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    if (title.trim() === "" || company.trim() === "" || description.trim() === "") {
      setError("Title, company and the job text are required.");
      return;
    }
    onSubmit(
      buildPastedJob(
        {
          title: title.trim(),
          company: company.trim(),
          location: location.trim(),
          description: description.trim(),
        },
        tabUrl,
      ),
    );
  };

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        handleSubmit();
      }}
    >
      <h3>Paste the job</h3>
      <Field label="Job title" value={title} onChange={setTitle} />
      <Field label="Company" value={company} onChange={setCompany} />
      <Field label="Location" value={location} onChange={setLocation} />
      <Field label="Job text" multiline value={description} onChange={setDescription} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="submit" className="action">
          Use this job
        </button>
      </div>
    </form>
  );
}
