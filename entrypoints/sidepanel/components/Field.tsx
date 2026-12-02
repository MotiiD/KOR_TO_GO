interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  multiline?: boolean;
  type?: "text" | "password";
  hint?: string;
}

export function Field({
  label,
  value,
  onChange,
  error,
  multiline,
  type = "text",
  hint,
}: FieldProps) {
  return (
    <div className="stack">
      <label>
        {label}
        {multiline ? (
          <textarea
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
            }}
          />
        ) : (
          <input
            type={type}
            value={value}
            autoComplete="off"
            onChange={(e) => {
              onChange(e.target.value);
            }}
          />
        )}
      </label>
      {hint && <span className="muted">{hint}</span>}
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
