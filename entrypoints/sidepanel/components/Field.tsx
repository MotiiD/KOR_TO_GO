interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  multiline?: boolean;
  type?: "text" | "password";
  hint?: string;
  // The id of a <datalist> that offers suggestions; any other value can still be typed.
  list?: string;
}

export function Field({
  label,
  value,
  onChange,
  error,
  multiline,
  type = "text",
  hint,
  list,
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
            list={list}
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
