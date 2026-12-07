import type { Tone } from "../../../src/runState";

const RADIUS = 28;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// A glance at the score. The words and the exact score stay next to it, so the ring is decorative.
export function ScoreRing({ score, tone }: { score: number; tone: Tone }) {
  const filled = (Math.min(Math.max(score, 0), 100) / 100) * CIRCUMFERENCE;
  return (
    <div className={`score-ring ${tone}`} aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <circle className="track" cx="32" cy="32" r={RADIUS} />
        <circle
          className="value"
          cx="32"
          cy="32"
          r={RADIUS}
          strokeDasharray={`${filled} ${CIRCUMFERENCE}`}
        />
      </svg>
      <span className="number mono">{score}</span>
    </div>
  );
}
