import { CLOSE_SCORE, TARGET_SCORE } from "./config";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function splitLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

export function formatCost(usd: number): string {
  return `$${usd.toFixed(3)}`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function scoreTone(score: number): "pass" | "close" | "low" {
  if (score >= TARGET_SCORE) return "pass";
  if (score >= CLOSE_SCORE) return "close";
  return "low";
}
