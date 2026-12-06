import { useState } from "react";
import { DEFAULT_SCORER_MODEL, DEFAULT_TAILOR_MODEL } from "../../../src/config";
import { splitLines } from "../../../src/format";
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
import { useStored } from "../hooks/useStored";

function SettingsForm({ profile, settings }: { profile: Profile; settings: Settings }) {
  const [profileDraft, setProfileDraft] = useState(profile);
  const [citiesText, setCitiesText] = useState(profile.willingCities.join("\n"));
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [message, setMessage] = useState<{ kind: "saved" | "error"; text: string } | null>(null);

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
      setMessage({ kind: "saved", text: "Saved" });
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
        hint={`Default: ${DEFAULT_TAILOR_MODEL}`}
        onChange={(tailorModel) => {
          updateSettings({ tailorModel });
        }}
      />
      <Field
        label="Scorer model"
        value={settingsDraft.scorerModel}
        hint={`Default: ${DEFAULT_SCORER_MODEL}`}
        onChange={(scorerModel) => {
          updateSettings({ scorerModel });
        }}
      />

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
