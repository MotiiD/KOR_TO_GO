import { useState } from "react";
import { splitLines } from "../../../src/format";
import { ResumeSchema, type Education, type Experience, type Resume } from "../../../src/model";
import { Field } from "./Field";

interface ResumeFormProps {
  initial: Resume;
  onSave: (resume: Resume) => Promise<void>;
  onCancel: () => void;
}

function move<T>(list: T[], index: number, offset: -1 | 1): T[] {
  const target = index + offset;
  const item = list[index];
  const other = list[target];
  if (item === undefined || other === undefined) return list;
  const copy = [...list];
  copy[index] = other;
  copy[target] = item;
  return copy;
}

function replaceAt<T>(list: T[], index: number, item: T): T[] {
  return list.map((existing, i) => (i === index ? item : existing));
}

function removeAt<T>(list: T[], index: number): T[] {
  return list.filter((_, i) => i !== index);
}

export function ResumeForm({ initial, onSave, onCancel }: ResumeFormProps) {
  const [draft, setDraft] = useState<Resume>(initial);
  const [skillsText, setSkillsText] = useState(initial.skills.join("\n"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState<string | null>(null);

  const update = (patch: Partial<Resume>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };
  const updateContact = (patch: Partial<Resume["contact"]>) => {
    update({ contact: { ...draft.contact, ...patch } });
  };
  const updateExperience = (index: number, entry: Experience) => {
    update({ experience: replaceAt(draft.experience, index, entry) });
  };
  const updateEducation = (index: number, entry: Education) => {
    update({ education: replaceAt(draft.education, index, entry) });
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
          {entry.bullets.map((bullet, bulletIndex) => (
            <div key={bullet.id} className="stack">
              <Field
                label={`Bullet ${bulletIndex + 1}`}
                multiline
                value={bullet.text}
                error={errors[`experience.${index}.bullets.${bulletIndex}.text`]}
                onChange={(text) => {
                  updateExperience(index, {
                    ...entry,
                    bullets: replaceAt(entry.bullets, bulletIndex, { ...bullet, text }),
                  });
                }}
              />
              <div className="row">
                <button
                  type="button"
                  className="plain"
                  disabled={bulletIndex === 0}
                  onClick={() => {
                    updateExperience(index, {
                      ...entry,
                      bullets: move(entry.bullets, bulletIndex, -1),
                    });
                  }}
                >
                  Move up
                </button>
                <button
                  type="button"
                  className="plain"
                  disabled={bulletIndex === entry.bullets.length - 1}
                  onClick={() => {
                    updateExperience(index, {
                      ...entry,
                      bullets: move(entry.bullets, bulletIndex, 1),
                    });
                  }}
                >
                  Move down
                </button>
                <button
                  type="button"
                  className="plain"
                  onClick={() => {
                    updateExperience(index, {
                      ...entry,
                      bullets: removeAt(entry.bullets, bulletIndex),
                    });
                  }}
                >
                  Remove bullet
                </button>
              </div>
            </div>
          ))}
          {errors[`experience.${index}.bullets`] && (
            <span className="error" role="alert">
              {errors[`experience.${index}.bullets`]}
            </span>
          )}
          <div className="row">
            <button
              type="button"
              className="plain"
              onClick={() => {
                updateExperience(index, {
                  ...entry,
                  bullets: [...entry.bullets, { id: crypto.randomUUID(), text: "" }],
                });
              }}
            >
              Add bullet
            </button>
            <button
              type="button"
              className="plain"
              onClick={() => {
                update({ experience: removeAt(draft.experience, index) });
              }}
            >
              Remove experience
            </button>
          </div>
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
          <div className="row">
            <button
              type="button"
              className="plain"
              onClick={() => {
                update({ education: removeAt(draft.education, index) });
              }}
            >
              Remove education
            </button>
          </div>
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
