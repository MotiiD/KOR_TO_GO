import type { Tone } from "../../../src/runState";

interface StateBadgeProps {
  label: string;
  tone: Tone;
}

// Numbers (rounds, scores) are set in the mono font. Color is never the only signal: the label is always inside.
export function StateBadge({ label, tone }: StateBadgeProps) {
  const parts = label.split(/(\d+(?:\/\d+)?)/);
  return (
    <span className={`badge ${tone}`}>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <span key={index} className="mono">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </span>
  );
}
