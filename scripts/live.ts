import { readFileSync } from "node:fs";
import {
  COST_CAP_USD,
  DEFAULT_SCORER_MODEL,
  DEFAULT_TAILOR_MODEL,
  MAX_ROUNDS,
} from "../src/config";
import { callLine } from "../src/debug";
import { formatCost } from "../src/format";
import { runLoop } from "../src/loop";
import {
  JobPostingSchema,
  ProfileSchema,
  ResumeSchema,
  SettingsSchema,
  type CallTrace,
} from "../src/model";
import { score } from "../src/scorer";
import { tailor } from "../src/tailor";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return fail(`Could not read ${path}`);
  }
}

const apiKey = process.env.OPENROUTER_API_KEY?.trim();
if (!apiKey) fail("OPENROUTER_API_KEY is missing in .env");

const jobFlag = process.argv.indexOf("--job");
const jobPath = jobFlag === -1 ? undefined : process.argv[jobFlag + 1];
if (!jobPath) fail("Usage: npm run live -- --job tests/fixtures/jobs/<file>");

const job = JobPostingSchema.parse(readJson(jobPath));
const base = ResumeSchema.parse(readJson("tests/fixtures/resumes/alex-rivera.json"));
const profile = ProfileSchema.parse(readJson("tests/fixtures/profiles/alex-rivera.json"));
const settings = SettingsSchema.safeParse({
  apiKey,
  tailorModel: process.env.TAILOR_MODEL?.trim() || DEFAULT_TAILOR_MODEL,
  scorerModel: process.env.SCORER_MODEL?.trim() || DEFAULT_SCORER_MODEL,
});
if (!settings.success) fail(settings.error.issues[0]?.message ?? "Invalid settings");
const { tailorModel, scorerModel } = settings.data;

console.log(`Job: ${job.title} at ${job.company} (${job.location})`);
console.log(`Models: tailor ${tailorModel}, scorer ${scorerModel}`);

const opts = {
  apiKey,
  onCall: (trace: CallTrace) => {
    console.log(`  ${callLine(trace)}`);
  },
};
let spentBefore = 0;
const result = await runLoop(
  { job, base, profile },
  {
    tailor: (input) => tailor(input, tailorModel, opts),
    score: (j, resume) => score(j, resume, scorerModel, opts),
    onProgress: (p) => {
      if (p.step === "scored" && p.score !== undefined) {
        const line = `Round ${p.round} of ${MAX_ROUNDS}: ${p.score}/100  ${formatCost(p.costUsd - spentBefore)}`;
        console.log(line);
        spentBefore = p.costUsd;
      }
    },
  },
);

console.log(`Outcome: ${result.outcome}${result.error ? ` (${result.error})` : ""}`);
if (result.best) {
  console.log(`Best: round ${result.best.round}, ${result.best.score}/100`);
  console.log(`Headline: ${result.best.resume.headline}`);
  console.log(`City: ${result.best.resume.city}`);
  console.log(
    `Flags: ${result.best.flags.map((f) => `${f.skill} (close to ${f.closeTo})`).join(", ") || "none"}`,
  );
  console.log(`Gaps: ${result.best.gaps.join(" | ") || "none"}`);
  console.log(`Missing: ${result.best.missing.join(" | ") || "none"}`);
  for (const revert of result.best.reverts) console.log(`Guard: ${revert}`);
}
console.log(`Total cost: ${formatCost(result.costUsd)} (cap ${formatCost(COST_CAP_USD)})`);
