import { useState } from "react";
import type { Profile, Resume } from "../../../src/model";
import {
  deleteResume,
  getProfile,
  getResumes,
  saveResume,
  watchProfile,
  watchResumes,
} from "../../../src/storage";
import { ResumeForm } from "../components/ResumeForm";
import { useStored } from "../hooks/useStored";

function blankResume(profile: Profile): Resume {
  return {
    id: crypto.randomUUID(),
    label: "",
    contact: {
      fullName: profile.fullName,
      email: profile.email,
      phone: profile.phone,
      linkedinUrl: profile.linkedinUrl,
    },
    headline: "",
    city: profile.city,
    summary: "",
    experience: [],
    skills: [],
    education: [],
  };
}

export function ResumesScreen() {
  const { value: resumes, error: resumesError } = useStored(getResumes, watchResumes);
  const { value: profile, error: profileError } = useStored(getProfile, watchProfile);
  const [editing, setEditing] = useState<Resume | null>(null);

  const error = resumesError ?? profileError;
  if (error) return <p className="error">{error}</p>;
  if (!resumes || !profile) return <p className="muted">Loading</p>;

  if (editing) {
    return (
      <ResumeForm
        key={editing.id}
        initial={editing}
        onSave={async (resume) => {
          await saveResume(resume);
          setEditing(null);
        }}
        onCancel={() => {
          setEditing(null);
        }}
      />
    );
  }

  return (
    <>
      <div className="row-between">
        <h2>Base resumes</h2>
        <button
          className="action"
          onClick={() => {
            setEditing(blankResume(profile));
          }}
        >
          New resume
        </button>
      </div>
      {resumes.length === 0 && <p className="muted">No base resumes yet.</p>}
      {resumes.map((resume) => (
        <div key={resume.id} className="card row-between">
          <div>
            <strong>{resume.label}</strong>
            <div className="muted">
              {resume.headline}
              {resume.city && ` · ${resume.city}`}
            </div>
          </div>
          <div className="row">
            <button
              className="plain"
              onClick={() => {
                setEditing(resume);
              }}
            >
              Edit
            </button>
            <button
              className="plain"
              onClick={() => {
                void deleteResume(resume.id);
              }}
            >
              Delete
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
