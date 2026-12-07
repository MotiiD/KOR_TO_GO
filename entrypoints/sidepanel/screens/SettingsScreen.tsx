import { useState } from "react";
import { DEFAULT_SCORER_MODEL, DEFAULT_TAILOR_MODEL } from "../../../src/config";
import { requestAllSitesAccess, revokeAllSitesAccess } from "../../../src/access";
import { formatModelPrice, splitLines } from "../../../src/format";
import type { ModelInfo } from "../../../src/llm/openrouter";
import { OutputFormatSchema, type Profile, type Settings } from "../../../src/model";
import {
  getProfile,
  getSettings,
  saveProfile,
  saveSettings,
  watchProfile,
  watchSettings,
} from "../../../src/storage";
import { Field } from "../components/Field";
import { useAllSitesAccess } from "../hooks/useAllSitesAccess";
import { useModels } from "../hooks/useModels";
import { useStored } from "../hooks/useStored";

// A warning only: OpenRouter adds models often, and a typed id may be new.
function unknownModels(models: ModelInfo[], settings: Settings): string[] {
  if (models.length === 0) return [];
  const known = new Set(models.map((m) => m.id));
  return [settings.tailorModel, settings.scorerModel].filter((id) => !known.has(id));
}

function SettingsForm({ profile, settings }: { profile: Profile; settings: Settings }) {
  const [profileDraft, setProfileDraft] = useState(profile);
  const [citiesText, setCitiesText] = useState(profile.willingCities.join("\n"));
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [message, setMessage] = useState<{ kind: "saved" | "error"; text: string } | null>(null);
  const models = useModels();
  const siteAccess = useAllSitesAccess();

  const updateProfile = (patch: Partial<Profile>) => {
    setProfileDraft((current) => ({ ...current, ...patch }));
  };
  const updateSettings = (patch: Partial<Settings>) => {
    setSettingsDraft((current) => ({ ...current, ...patch }));
  };

  const handleSave = async () => {
    try {
      await saveSettings(settingsDraft);
      await saveProfile({ ...profileDraft, willingCities: splitLines(citiesText) });
      const unknown = unknownModels(models, settingsDraft);
      setMessage({
        kind: "saved",
        text:
          unknown.length === 0
            ? "Saved"
            : `Saved. Not in OpenRouter's list of models with structured output: ${unknown.join(", ")}`,
      });
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : String(e) });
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
      <h2>Profile</h2>
      <Field
        label="Full name"
        value={profileDraft.fullName}
        onChange={(fullName) => {
          updateProfile({ fullName });
        }}
      />
      <Field
        label="Email"
        value={profileDraft.email}
        onChange={(email) => {
          updateProfile({ email });
        }}
      />
      <Field
        label="Phone"
        value={profileDraft.phone}
        onChange={(phone) => {
          updateProfile({ phone });
        }}
      />
      <Field
        label="City"
        value={profileDraft.city}
        onChange={(city) => {
          updateProfile({ city });
        }}
      />
      <Field
        label="LinkedIn URL"
        value={profileDraft.linkedinUrl}
        onChange={(linkedinUrl) => {
          updateProfile({ linkedinUrl });
        }}
      />
      <Field
        label="Cities I'm willing to work in"
        multiline
        hint="One per line"
        value={citiesText}
        onChange={setCitiesText}
      />
      <label className="row">
        <input
          type="checkbox"
          checked={profileDraft.openToRelocation}
          onChange={(e) => {
            updateProfile({ openToRelocation: e.target.checked });
          }}
        />
        Open to relocation
      </label>

      <h2>Settings</h2>
      <Field
        label="OpenRouter API key"
        type="password"
        hint="Stored only in this browser"
        value={settingsDraft.apiKey}
        onChange={(apiKey) => {
          updateSettings({ apiKey });
        }}
      />
      <label>
        Resume file format
        <select
          value={settingsDraft.outputFormat}
          onChange={(e) => {
            updateSettings({ outputFormat: OutputFormatSchema.parse(e.target.value) });
          }}
        >
          {OutputFormatSchema.options.map((option) => (
            <option key={option} value={option}>
              {option.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      <Field
        label="Tailor model"
        value={settingsDraft.tailorModel}
        list="model-options"
        hint={`Default: ${DEFAULT_TAILOR_MODEL}`}
        onChange={(tailorModel) => {
          updateSettings({ tailorModel });
        }}
      />
      <Field
        label="Scorer model"
        value={settingsDraft.scorerModel}
        list="model-options"
        hint={`Default: ${DEFAULT_SCORER_MODEL}`}
        onChange={(scorerModel) => {
          updateSettings({ scorerModel });
        }}
      />

      <datalist id="model-options">
        {models.map((model) => (
          <option key={model.id} value={model.id}>
            {formatModelPrice(model.promptPerMillion, model.completionPerMillion)}
          </option>
        ))}
      </datalist>
      {unknownModels(models, settingsDraft).length > 0 && (
        <p className="notice">
          Not in OpenRouter&apos;s list of models with structured output:{" "}
          {unknownModels(models, settingsDraft).join(", ")}. A run with it may fail.
        </p>
      )}
      <div className="row">
        <button
          type="button"
          className="plain"
          onClick={() => {
            updateSettings({
              tailorModel: DEFAULT_TAILOR_MODEL,
              scorerModel: DEFAULT_SCORER_MODEL,
            });
          }}
        >
          Use recommended models
        </button>
      </div>
      <div className="stack">
        <strong>Read job pages on any site</strong>
        <span className="muted">
          {siteAccess === null
            ? "Checking"
            : siteAccess
              ? "Allowed. Careers pages on any site can be read while this panel is open on them."
              : "Not allowed. Only LinkedIn, Greenhouse and Lever pages can be read."}
        </span>
        <div className="row">
          <button
            type="button"
            className="plain"
            disabled={siteAccess === null}
            onClick={() => {
              void (siteAccess ? revokeAllSitesAccess() : requestAllSitesAccess());
            }}
          >
            {siteAccess ? "Stop allowing" : "Allow on all sites"}
          </button>
        </div>
      </div>
      <label className="row">
        <input
          type="checkbox"
          checked={settingsDraft.debug}
          onChange={(e) => {
            updateSettings({ debug: e.target.checked });
          }}
        />
        Debug mode
      </label>
      {message && (
        <p className={message.kind === "error" ? "error" : undefined} role="status">
          {message.text}
        </p>
      )}
      <div className="row">
        <button type="submit" className="action">
          Save
        </button>
      </div>
    </form>
  );
}

export function SettingsScreen() {
  const { value: profile, error: profileError } = useStored(getProfile, watchProfile);
  const { value: settings, error: settingsError } = useStored(getSettings, watchSettings);

  const error = profileError ?? settingsError;
  if (error) return <p className="error">{error}</p>;
  if (!profile || !settings) return <p className="muted">Loading</p>;
  return <SettingsForm profile={profile} settings={settings} />;
}
