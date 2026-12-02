export type Tone = "pass" | "close" | "low" | "action" | "neutral";

interface StateBadgeProps {
  label: string;
  tone: Tone;
}

// Color is never the only signal: the label always sits inside the badge.
export function StateBadge({ label, tone }: StateBadgeProps) {
  return <span className={`badge ${tone}`}>{label}</span>;
}
