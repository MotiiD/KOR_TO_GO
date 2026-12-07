import type { Bullet } from "../../../src/model";
import { move, removeAt, replaceAt } from "../../../src/lists";
import { Field } from "./Field";

interface BulletsEditorProps {
  bullets: Bullet[];
  // The prefix of this list's error keys, for example "experience.0" or "projects.1".
  errorPath: string;
  errors: Record<string, string>;
  onChange: (bullets: Bullet[]) => void;
  // Called when a bullet moves or is removed, because errors are kept by position.
  onRestructure: () => void;
}

// The bullets of one experience entry or project: edit, reorder, remove, add.
export function BulletsEditor({
  bullets,
  errorPath,
  errors,
  onChange,
  onRestructure,
}: BulletsEditorProps) {
  return (
    <>
      {bullets.map((bullet, index) => (
        <div key={bullet.id} className="stack">
          <Field
            label={`Bullet ${index + 1}`}
            multiline
            value={bullet.text}
            error={errors[`${errorPath}.bullets.${index}.text`]}
            onChange={(text) => {
              onChange(replaceAt(bullets, index, { ...bullet, text }));
            }}
          />
          <div className="row">
            <button
              type="button"
              className="plain"
              disabled={index === 0}
              onClick={() => {
                onRestructure();
                onChange(move(bullets, index, -1));
              }}
            >
              Move up
            </button>
            <button
              type="button"
              className="plain"
              disabled={index === bullets.length - 1}
              onClick={() => {
                onRestructure();
                onChange(move(bullets, index, 1));
              }}
            >
              Move down
            </button>
            <button
              type="button"
              className="plain"
              onClick={() => {
                onRestructure();
                onChange(removeAt(bullets, index));
              }}
            >
              Remove bullet
            </button>
          </div>
        </div>
      ))}
      {errors[`${errorPath}.bullets`] && (
        <span className="error" role="alert">
          {errors[`${errorPath}.bullets`]}
        </span>
      )}
      <div className="row">
        <button
          type="button"
          className="plain"
          onClick={() => {
            onChange([...bullets, { id: crypto.randomUUID(), text: "" }]);
          }}
        >
          Add bullet
        </button>
      </div>
    </>
  );
}
