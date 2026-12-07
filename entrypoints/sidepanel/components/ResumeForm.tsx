import { useState } from "react";
import { splitLines } from "../../../src/format";
import { move, removeAt, replaceAt } from "../../../src/lists";
import {
  ResumeSchema,
  type Certification,
  type Education,
  type Experience,
  type Language,
  type Project,
  type Resume,
} from "../../../src/model";
import { BulletsEditor } from "./BulletsEditor";
import { EntryActions } from "./EntryActions";
import { Field } from "./Field";

interface ResumeFormProps {
  initial: Resume;
  onSave: (resume: Resume) => Promise<void>;
  onCancel: () => void;
}

export function ResumeForm({ initial, onSave, onCancel }: ResumeFormProps) {
  const [draft, setDraft] = useState<Resume>(initial);
  const [skillsText, setSkillsText] = useState(initial.skills.join("\n"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const update = (patch: Partial<Resume>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  // Errors are kept by position, so they are dropped when an entry moves or goes.
  const restructure = (patch: Partial<Resume>) => {
    setErrors({});
    update(patch);
  };
  const updateContact = (patch: Partial<Resume["contact"]>) => {
    update({ contact: { ...draft.contact, ...patch } });
  };
  const updateExperience = (index: number, entry: Experience) => {
    update({ experience: replaceAt(draft.experience, index, entry) });
  };
  const updateProject = (index: number, entry: Project) => {
    update({ projects: replaceAt(draft.projects, index, entry) });
  };
  const updateEducation = (index: number, entry: Education) => {
    update({ education: replaceAt(draft.education, index, entry) });
  };
  const updateCertification = (index: number, entry: Certification) => {
    update({ certifications: replaceAt(draft.certifications, index, entry) });
  };
  const updateLanguage = (index: number, entry: Language) => {
    update({ languages: replaceAt(draft.languages, index, entry) });
  };

  const handleSave = async () => {
    const parsed = ResumeSchema.safeParse({ ...draft, skills: splitLines(skillsText) });
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        found[issue.path.join(".")] ??= issue.message;
      }
      setErrors(found);
      return;
    }
    setErrors({});
    try {
      await onSave(parsed.data);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void handleSave();
      }}
    >
      <Field
        label="Label"
        value={draft.label}
        onChange={(label) => {
          update({ label });
        }}
        error={errors.label}
        hint="Shown in the picker, for example Backend"
      />

      <h3>Contact</h3>
      <Field
        label="Full name"
        value={draft.contact.fullName}
        onChange={(fullName) => {
          updateContact({ fullName });
        }}
      />
      <Field
        label="Email"
        value={draft.contact.email}
        onChange={(email) => {
          updateContact({ email });
        }}
      />
      <Field
        label="Phone"
        value={draft.contact.phone}
        onChange={(phone) => {
          updateContact({ phone });
        }}
      />
      <Field
        label="LinkedIn URL"
        value={draft.contact.linkedinUrl}
        onChange={(linkedinUrl) => {
          updateContact({ linkedinUrl });
        }}
      />

      <h3>Headline</h3>
      <Field
        label="Headline title"
        value={draft.headline}
        onChange={(headline) => {
          update({ headline });
        }}
        error={errors.headline}
      />
      <Field
        label="City"
        value={draft.city}
        onChange={(city) => {
          update({ city });
        }}
      />
      <Field
        label="Summary"
        multiline
        value={draft.summary}
        onChange={(summary) => {
          update({ summary });
        }}
      />

      <h3>Experience</h3>
      {draft.experience.map((entry, index) => (
        <fieldset key={entry.id} className="card stack">
          <legend>{`Experience ${index + 1}`}</legend>
          <Field
            label="Employer"
            value={entry.employer}
            error={errors[`experience.${index}.employer`]}
            onChange={(employer) => {
              updateExperience(index, { ...entry, employer });
            }}
          />
          <Field
            label="Title"
            value={entry.title}
            error={errors[`experience.${index}.title`]}
            onChange={(title) => {
              updateExperience(index, { ...entry, title });
            }}
          />
          <div className="row">
            <Field
              label="Start"
              value={entry.start}
              error={errors[`experience.${index}.start`]}
              onChange={(start) => {
                updateExperience(index, { ...entry, start });
              }}
            />
            <Field
              label="End"
              value={entry.end}
              onChange={(end) => {
                updateExperience(index, { ...entry, end });
              }}
            />
          </div>
          <BulletsEditor
            bullets={entry.bullets}
            errorPath={`experience.${index}`}
            errors={errors}
            onRestructure={() => {
              setErrors({});
            }}
            onChange={(bullets) => {
              updateExperience(index, { ...entry, bullets });
            }}
          />
          <EntryActions
            index={index}
            count={draft.experience.length}
            noun="experience"
            onRemove={() => {
              restructure({ experience: removeAt(draft.experience, index) });
            }}
          />
        </fieldset>
      ))}
      <div className="row">
        <button
          type="button"
          className="plain"
          onClick={() => {
            update({
              experience: [
                ...draft.experience,
                {
                  id: crypto.randomUUID(),
                  employer: "",
                  title: "",
                  start: "",
                  end: "",
                  bullets: [{ id: crypto.randomUUID(), text: "" }],
                },
              ],
            });
          }}
        >
          Add experience
        </button>
      </div>

      <h3>Projects</h3>
      {draft.projects.map((entry, index) => (
        <fieldset key={entry.id} className="card stack">
          <legend>{`Project ${index + 1}`}</legend>
          <Field
            label="Project name"
            value={entry.name}
            error={errors[`projects.${index}.name`]}
            onChange={(name) => {
              updateProject(index, { ...entry, name });
            }}
          />
          <Field
            label="Project link"
            value={entry.link}
            onChange={(link) => {
              updateProject(index, { ...entry, link });
            }}
          />
          <BulletsEditor
            bullets={entry.bullets}
            errorPath={`projects.${index}`}
            errors={errors}
            onRestructure={() => {
              setErrors({});
            }}
            onChange={(bullets) => {
              updateProject(index, { ...entry, bullets });
            }}
          />
          <EntryActions
            index={index}
            count={draft.projects.length}
            noun="project"
            onMove={(offset) => {
              restructure({ projects: move(draft.projects, index, offset) });
            }}
            onRemove={() => {
              restructure({ projects: removeAt(draft.projects, index) });
            }}
          />
        </fieldset>
      ))}
      <div className="row">
        <button
          type="button"
          className="plain"
          onClick={() => {
            update({
              projects: [
                ...draft.projects,
                {
                  id: crypto.randomUUID(),
                  name: "",
                  link: "",
                  bullets: [{ id: crypto.randomUUID(), text: "" }],
                },
              ],
            });
          }}
        >
          Add project
        </button>
      </div>

      <h3>Skills</h3>
      <Field label="Skills (one per line)" multiline value={skillsText} onChange={setSkillsText} />

      <h3>Education</h3>
      {draft.education.map((entry, index) => (
        <fieldset key={entry.id} className="card stack">
          <legend>{`Education ${index + 1}`}</legend>
          <Field
            label="School"
            value={entry.school}
            error={errors[`education.${index}.school`]}
            onChange={(school) => {
              updateEducation(index, { ...entry, school });
            }}
          />
          <Field
            label="Degree"
            value={entry.degree}
            error={errors[`education.${index}.degree`]}
            onChange={(degree) => {
              updateEducation(index, { ...entry, degree });
            }}
          />
          <div className="row">
            <Field
              label="Start"
              value={entry.start}
              onChange={(start) => {
                updateEducation(index, { ...entry, start });
              }}
            />
            <Field
              label="End"
              value={entry.end}
              onChange={(end) => {
                updateEducation(index, { ...entry, end });
              }}
            />
          </div>
          <EntryActions
            index={index}
            count={draft.education.length}
            noun="education"
            onRemove={() => {
              restructure({ education: removeAt(draft.education, index) });
            }}
          />
        </fieldset>
      ))}
      <div className="row">
        <button
          type="button"
          className="plain"
          onClick={() => {
            update({
              education: [
                ...draft.education,
                { id: crypto.randomUUID(), school: "", degree: "", start: "", end: "" },
              ],
            });
          }}
        >
          Add education
        </button>
      </div>

      <h3>Certifications</h3>
      {draft.certifications.map((entry, index) => (
        <fieldset key={entry.id} className="card stack">
          <legend>{`Certification ${index + 1}`}</legend>
          <Field
            label="Certification name"
            value={entry.name}
            error={errors[`certifications.${index}.name`]}
            onChange={(name) => {
              updateCertification(index, { ...entry, name });
            }}
          />
          <Field
            label="Issuer"
            value={entry.issuer}
            error={errors[`certifications.${index}.issuer`]}
            onChange={(issuer) => {
              updateCertification(index, { ...entry, issuer });
            }}
          />
          <Field
            label="Date"
            value={entry.date}
            onChange={(date) => {
              updateCertification(index, { ...entry, date });
            }}
          />
          <EntryActions
            index={index}
            count={draft.certifications.length}
            noun="certification"
            onMove={(offset) => {
              restructure({ certifications: move(draft.certifications, index, offset) });
            }}
            onRemove={() => {
              restructure({ certifications: removeAt(draft.certifications, index) });
            }}
          />
        </fieldset>
      ))}
      <div className="row">
        <button
          type="button"
          className="plain"
          onClick={() => {
            update({
              certifications: [
                ...draft.certifications,
                { id: crypto.randomUUID(), name: "", issuer: "", date: "" },
              ],
            });
          }}
        >
          Add certification
        </button>
      </div>

      <h3>Languages</h3>
      {draft.languages.map((entry, index) => (
        <fieldset key={entry.id} className="card stack">
          <legend>{`Language ${index + 1}`}</legend>
          <Field
            label="Language"
            value={entry.name}
            error={errors[`languages.${index}.name`]}
            onChange={(name) => {
              updateLanguage(index, { ...entry, name });
            }}
          />
          <Field
            label="Level"
            value={entry.level}
            onChange={(level) => {
              updateLanguage(index, { ...entry, level });
            }}
          />
          <EntryActions
            index={index}
            count={draft.languages.length}
            noun="language"
            onMove={(offset) => {
              restructure({ languages: move(draft.languages, index, offset) });
            }}
            onRemove={() => {
              restructure({ languages: removeAt(draft.languages, index) });
            }}
          />
        </fieldset>
      ))}
      <div className="row">
        <button
          type="button"
          className="plain"
          onClick={() => {
            update({
              languages: [...draft.languages, { id: crypto.randomUUID(), name: "", level: "" }],
            });
          }}
        >
          Add language
        </button>
      </div>

      {Object.keys(errors).length > 0 && (
        <p className="error" role="alert">
          Fix the fields marked above, then save again.
        </p>
      )}
      {saveError && (
        <p className="error" role="alert">
          {saveError}
        </p>
      )}
      <div className="row">
        <button type="submit" className="action">
          Save
        </button>
        <button type="button" className="plain" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
