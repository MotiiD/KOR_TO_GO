import { readdirSync, readFileSync } from "node:fs";
import {
  COST_CAP_USD,
  DEFAULT_SCORER_MODEL,
  DEFAULT_TAILOR_MODEL,
  LIVE_ALL_CAP_USD,
  MAX_ROUNDS,
} from "../src/config";
import { callLine } from "../src/debug";
import { formatCost } from "../src/format";
import { runLoop, type LoopResult } from "../src/loop";
import {
  JobPostingSchema,
  ProfileSchema,
  ResumeSchema,
  SettingsSchema,
  type CallTrace,
} from "../src/model";
import { score } from "../src/scorer";
import { tailor } from "../src/tailor";

const JOBS_DIR = "tests/fixtures/jobs";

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
const all = process.argv.includes("--all");
if (!jobPath && !all) {
  fail("Usage: npm run live -- --job tests/fixtures/jobs/<file>   or   npm run live -- --all");
}

const base = ResumeSchema.parse(readJson("tests/fixtures/resumes/alex-rivera.json"));
const profile = ProfileSchema.parse(readJson("tests/fixtures/profiles/alex-rivera.json"));
const settings = SettingsSchema.safeParse({
  apiKey,
  tailorModel: process.env.TAILOR_MODEL?.trim() || DEFAULT_TAILOR_MODEL,
  scorerModel: process.env.SCORER_MODEL?.trim() || DEFAULT_SCORER_MODEL,
});
if (!settings.success) fail(settings.error.issues[0]?.message ?? "Invalid settings");
const { tailorModel, scorerModel } = settings.data;

const opts = {
  apiKey,
  onCall: (trace: CallTrace) => {
    console.log(`  ${callLine(trace)}`);
  },
};

async function runJob(path: string): Promise<LoopResult> {
  const job = JobPostingSchema.parse(readJson(path));
  console.log(`Job: ${job.title} at ${job.company} (${job.location})`);
  console.log(`Models: tailor ${tailorModel}, scorer ${scorerModel}`);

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
  return result;
}

if (jobPath) {
  await runJob(jobPath);
} else {
  const files = readdirSync(JOBS_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort();
  let spent = 0;
  let broken = 0;
  const lines: string[] = [];
  for (const file of files) {
    if (spent + COST_CAP_USD > LIVE_ALL_CAP_USD) {
      lines.push(`${file}: skipped, it could pass the ${formatCost(LIVE_ALL_CAP_USD)} total cap`);
      continue;
    }
    console.log(`\n=== ${file}`);
    const result = await runJob(`${JOBS_DIR}/${file}`);
    spent += result.costUsd;
    if (result.outcome === "failed" || !result.best) broken += 1;
    const score = result.best ? `${result.best.score}/100` : "no score";
    lines.push(
      `${file}: ${result.outcome}, ${score}, ${result.rounds.length} round(s), ${formatCost(result.costUsd)}`,
    );
  }
  console.log("\n=== Summary");
  for (const line of lines) console.log(line);
  console.log(`Total cost: ${formatCost(spent)} (cap ${formatCost(LIVE_ALL_CAP_USD)})`);
  if (broken > 0) fail(`${broken} job(s) failed`);
}
