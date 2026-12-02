# Plan: Build 1, Tailor

This plan builds the first version of Resume Tailor from `docs/SPEC.md`, using the stack in `docs/TECH_STACK.md`, the rules in `docs/CODE_STANDARDS.md` and the workflow in `docs/PROCESS.md`. It starts from an empty repo (docs only) and runs in 6 phases on the branch `build/tailor`. Each phase builds on the last, adds its own tests, leaves `npm run check` green, is reviewed by a fresh subagent and is committed. Nothing from build 2 (Autofill) is in here.

When it's done, Matvey opens a job on LinkedIn, Greenhouse or Lever, clicks the extension icon and sees the side panel read the job and pick his closest base resume, with a one-line reason and a switch. He clicks "Tailor", watches `Round 2 of 5: 74/100` and the running cost, and gets the best version side by side with his base, every change highlighted, the remaining gaps, and the added skills waiting for his approval. Code, not prompts, guarantees no invented employers, titles, dates, schools or numbers, the city rule, the caps and the "different models" rule. Once every flag is approved or removed he downloads `Matvey_D_Backend_Developer.pdf`, and the run sits in his history where he marks it applied or rejected.

## 0. Before phase 1

- Node is not installed on this machine yet (`node` is not found in PowerShell). Install Node 22 LTS first: `winget install OpenJS.NodeJS.22`, then open a new PowerShell and check `node --version` prints `v22.x`.
- Create the branch: `git switch -c build/tailor`.
- Read section 10, "Decisions", before approving. Decisions 1–4 are settled; 5–10 still need a yes or a change.

## 1. Design

### 1.1 Folder and file map

```
resume-tailor/
  package.json            scripts, deps, "engines": { "node": ">=22" }
  wxt.config.ts           manifest: name, permissions, host_permissions, side_panel
  tsconfig.json           extends .wxt/tsconfig.json, strict
  eslint.config.js        flat config (rules in 1.16)
  .prettierrc.json
  vitest.config.ts        WxtVitest plugin, happy-dom, coverage 80% lines on src/**
  playwright.config.ts    one project, Chromium, extension from .output/chrome-mv3
  vite.live.config.ts     SSR build of scripts/live.ts (why: see 1.10)
  .husky/pre-commit       npm run check
  .env.example            OPENROUTER_API_KEY=, TAILOR_MODEL=, SCORER_MODEL=
  README.md
  entrypoints/
    background.ts                 service worker: open panel on click, start-run handler, recovery
    linkedin.content.ts           content script, serves read-job with the LinkedIn adapter
    greenhouse.content.ts         same with the Greenhouse adapter
    lever.content.ts              same with the Lever adapter
    sidepanel/
      index.html
      main.tsx                    mounts <App/>, imports fonts and styles.css
      App.tsx                     header + tab bar: Job, Resumes, History, Settings
      styles.css                  brand tokens as CSS variables, light/dark
      screens/JobScreen.tsx       reading, ready, progress, result, approval, PDF
      screens/ResumesScreen.tsx   list + ResumeForm
      screens/HistoryScreen.tsx   table, status select, open a record
      screens/SettingsScreen.tsx  profile + API key + models
      components/StateBadge.tsx   label + color from src/runState.ts
      components/ResumeForm.tsx
      components/ResultView.tsx   side-by-side, changes, flags, gaps
      components/PasteJobForm.tsx
      hooks/useActiveJobTab.ts    active tab URL -> adapter match
      hooks/useStored.ts          subscribes to a storage record via src/storage.ts
  src/
    config.ts       every fixed number and default
    model.ts        Zod schemas + inferred types for all records (Resume, Profile, Settings, JobPosting, Run, HistoryRecord, Flag)
    storage.ts      the only chrome.storage access, one get/save/watch per record
    messages.ts     Zod schemas for the two runtime messages
    llm/openrouter.ts   the only OpenRouter client: chatJson()
    prompts/tailor.txt, prompts/scorer.txt
    tailor.ts       builds the tailor request, calls chatJson with TailorReplySchema
    scorer.ts       builds the scorer request, calls chatJson with ScoreReplySchema
    honesty.ts      guard(base, reply, ctx) -> repaired resume, flags, reverts
    city.ts         cityFor(job, profile, baseCity)
    loop.ts         runLoop(): rounds, target, caps, retries surfaced, best version
    changes.ts      listChanges(base, tailored) for the result view
    pick.ts         pickBaseResume(job, resumes) -> { resumeId, reason }
    resumeText.ts   resumeToText(resume): the plain text the scorer and PDF see
    approval.ts     flag updates, resumeForPdf(record) (refuses while flags are pending)
    pdf.ts          buildPdf(resume) -> Uint8Array, pdfFileName(fullName, jobTitle)
    runState.ts     displayState(run, record) -> { label, tone }
    format.ts       formatCost, formatDate, scoreTone
    keepalive.ts    keepAlive() -> stop function
    sites/types.ts      SiteAdapter interface
    sites/jsonld.ts     readJobPostingJsonLd(doc): shared, public
    sites/text.ts       htmlToText(el): shared, public
    sites/linkedin.ts, sites/greenhouse.ts, sites/lever.ts
    sites/index.ts      adapters[], adapterFor(url)
    sites/serve.ts      serveJobReads(adapter): the content-script listener
  scripts/live.ts
  tests/
    unit/*.test.ts                one file per src module
    e2e/*.spec.ts
    helpers/llmStub.ts            OpenRouter-shaped replies, scripted per call
    helpers/extension.ts          Playwright fixture: launch Chromium with the extension, find its id, open the panel
    helpers/factories.ts          fictional resume/profile/settings/job builders
    fixtures/pages/*.html         trimmed job pages per site
    fixtures/jobs/*.json          job texts for live.ts and unit tests
    fixtures/resumes/*.json       fictional person "Alex Rivera"
```

Why this shape: it is the layout `docs/TECH_STACK.md` names, plus a few small modules (`city.ts`, `pick.ts`, `changes.ts`, `approval.ts`, `runState.ts`, `format.ts`, `keepalive.ts`, `resumeText.ts`) so that each module has one job (standard 8, 11) and every rule from the spec lands in a pure function that a unit test can hit (standard 14).

### 1.2 Module dependencies

```
config, model           <- everything (leaf modules, import nothing of ours except model -> config)
llm/openrouter          <- tailor, scorer
prompts/*.txt           <- tailor, scorer
resumeText              <- scorer, pdf
city                    <- honesty
honesty                 <- loop
tailor, scorer          <- loop
loop                    <- background, scripts/live
storage, messages       <- background, sidepanel, content scripts (messages only)
sites/*                 <- content scripts (read), sidepanel (adapterFor, canonicalUrl)
pick, changes, approval, pdf, runState, format  <- sidepanel
keepalive               <- background
```

Two rules keep this honest:

- **`loop.ts` and everything below it never touch `chrome.*` or `browser`.** It receives its inputs and an `onProgress` callback. Why: the same loop then runs in the service worker, in unit tests and in `scripts/live.ts` under plain Node. The ESLint `no-restricted-imports` rule bans `wxt/browser` in `src/llm`, `src/tailor.ts`, `src/scorer.ts`, `src/honesty.ts`, `src/city.ts`, `src/loop.ts`.
- **No cycles:** `import-x/no-cycle` is an ESLint error.

### 1.3 The flow

1. Matvey clicks the toolbar icon. `background.ts` calls `browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })` on install, so the click opens the panel. Why: it is Chrome's own way (standard 10) and needs no popup.
2. The panel (`useActiveJobTab`) reads the active tab's URL and asks `adapterFor(url)`. It re-checks on `tabs.onActivated` and `tabs.onUpdated` (URL changes, which also covers LinkedIn's single-page navigation).
3. No adapter matches: the Job screen says "This page isn't a LinkedIn, Greenhouse or Lever job" and offers the paste form.
4. An adapter matches: the panel computes the canonical URL and looks it up in history. If a record exists, it shows that record and a "Tailor again" button, and stops (spec: never starts a second run on its own).
5. Otherwise state **Reading job**: the panel sends `{ type: "read-job" }` to the tab's content script. The content script runs the adapter on `document` and replies with a `JobPosting` or a reason. A failed read (no reply because the tab was open before the extension was installed, or the adapter returned null) shows "Couldn't read this job. Reload the page, or paste the job text." plus the paste form.
6. State **Ready**: title, company, location, the picked base resume, its one-line reason, and a select to switch. One Action button: "Tailor".
7. "Tailor" sends `{ type: "start-run", job, resumeId }` to the background. The background loads settings, profile and the resume from storage, refuses if a run is already active or the key is missing, writes a new `run` record and starts `runLoop`.
8. Each round: **Tailoring** (tailor call, then the honesty guard), **Scoring** (scorer call). After every step the background writes the `run` record; the panel re-renders from `storage.onChanged`. Why storage and not messages for progress: the panel may be closed and reopened mid-run, and the record survives that; there is one source of truth.
9. The loop ends with **Target reached**, **Best of 5 rounds**, **Cost limit reached** or **Failed**. If at least one version was scored, the background writes the history record (best version, base snapshot, score, gaps, cost, flags) and points the run at it.
10. The panel shows the result. If flags are pending: **Needs your approval**. When none are pending: **PDF ready** and a "Download PDF" button. The PDF is built in the panel (it has a DOM for the download link) from `resumeForPdf(record)`.
11. Matvey sets applied or rejected in History.

### 1.4 States

`Reading job` and `Ready` live in the panel only (no run exists yet). The rest come from the `run` record and its history record through the pure function `displayState()` in `src/runState.ts`, so the labels and colors are unit-tested once.

| State | Meaning | Label on screen | Color |
|---|---|---|---|
| Reading job | The panel asked the content script for the job and is waiting | `Reading job` | Action blue `#2563EB` |
| Ready | A job is read (or pasted) and a base resume picked; nothing is running | `Ready` | Ink on the panel surface |
| Tailoring | Round n's tailor call (with retries) is in flight | `Round 3 of 5: tailoring` | Action blue |
| Scoring | Round n's scorer call is in flight | `Round 3 of 5: scoring`, then `Round 3 of 5: 74/100` once scored | Action blue |
| Target reached | A round scored 80 or more; the loop stopped there | `Target reached` | Pass green `#16A34A` |
| Best of 5 rounds | 5 rounds ran and none reached 80; the best one is kept | `Best of 5 rounds` | Close amber `#D97706`, ink text |
| Cost limit reached | The next call would take the run past $0.10, so the loop stopped | `Cost limit reached` | Close amber |
| Needs your approval | The loop ended with a version, and at least one added skill is pending | `2 skills need your approval` | Close amber |
| PDF ready | A version exists and no flag is pending | `PDF ready` | Pass green |
| Failed | A call failed 3 times, or the worker was interrupted | `Failed` + the error | Low red `#DC2626` |

The outcome (Target reached, Best of 5 rounds, Cost limit reached, Failed) stays visible in the result header after the state moves on to Needs your approval or PDF ready, for example `Target reached · 84/100`. A score badge always shows the number next to its color (BRAND: color is never the only signal): green at 80+, amber at 60–79, red below 60.

### 1.5 Storage records

All in `chrome.storage.local`, only through `src/storage.ts`. Every read is parsed with its Zod schema from `src/model.ts` (an edge, standard 4); a missing key returns the default. Functions, one set per record (standard 7):

| Key | Shape | Functions |
|---|---|---|
| `resumes` | `Resume[]` | `getResumes`, `saveResume` (insert or replace by id), `deleteResume`, `watchResumes` |
| `profile` | `Profile` | `getProfile`, `saveProfile`, `watchProfile` |
| `settings` | `Settings` | `getSettings`, `saveSettings` (throws if the models are equal), `watchSettings` |
| `history` | `HistoryRecord[]`, newest first | `getHistory`, `findHistoryByUrl`, `saveHistoryRecord` (replace by url), `setHistoryStatus`, `updateFlags`, `watchHistory` |
| `run` | `Run \| null` | `getRun`, `saveRun`, `watchRun` |

Shapes (Zod in `model.ts`, TypeScript types via `z.infer`):

```ts
Resume = {
  id: string; label: string;                    // "Backend", shown in the picker
  contact: { fullName; email; phone; linkedinUrl };
  headline: string; city: string; summary: string;
  experience: { id; employer; title; start; end; bullets: { id; text }[] }[];
  skills: string[];
  education: { id; school; degree; start; end }[];
}
Profile = { fullName; email; phone; linkedinUrl; city; willingCities: string[]; openToRelocation: boolean }
Settings = { apiKey: string; tailorModel: string; scorerModel: string }   // refine: tailorModel !== scorerModel
JobPosting = { url; site: "linkedin" | "greenhouse" | "lever" | "pasted"; title; company; location; description }
Flag = { id; skill; closeTo; status: "pending" | "approved" | "removed" }
Run = {
  id; jobUrl; jobTitle; resumeId; startedAt;
  status: "tailoring" | "scoring" | "target-reached" | "best-of-rounds" | "cost-limit" | "failed";
  round: number; costUsd: number;
  rounds: { round; score; costUsd }[];
  error: string | null;
}
HistoryRecord = {
  url; job: JobPosting; date;                   // ISO; shown as "2 Dec 2026"
  baseResume: Resume;                           // snapshot, so edits to the base later don't break the diff
  finalResume: Resume;                          // best version after the guard, flagged skills included
  score; gaps: string[]; costUsd; rounds;
  outcome: "target-reached" | "best-of-rounds" | "cost-limit" | "failed";
  error: string | null;
  flags: Flag[]; reverts: string[];
  status: "tailored" | "applied" | "rejected";
}
```

Why a base snapshot: Matvey may edit his base resume next week; the result view and the PDF must still describe what was actually tailored.

Why the resume has its own contact block although the profile also has one: the spec lists contact details on the resume form. A new resume is prefilled from the profile so he never types them twice.

The API key (rule 7): only `saveSettings` writes it, only to `storage.local`; ESLint bans `storage.sync` everywhere (`no-restricted-properties`); ESLint bans `console` in `src/` and `entrypoints/`; the only code that reads it for a request is `chatJson`, which sends it in the `Authorization` header to the OpenRouter base URL and nowhere else. Unit and e2e tests check each of these.

### 1.6 Messages

Only two runtime messages; everything else goes through storage. Both are Zod schemas in `src/messages.ts`, parsed on receipt (why: `onMessage` hands us `unknown`, and parsing is the honest way to type it without an `as` cast, standard 6).

| From → to | Message | Reply |
|---|---|---|
| Side panel → content script (`browser.tabs.sendMessage(tabId, …)`) | `{ type: "read-job" }` | `{ ok: true, job: JobPosting } \| { ok: false, reason: string }` |
| Side panel → background (`browser.runtime.sendMessage`) | `{ type: "start-run", job: JobPosting, resumeId: string }` | `{ ok: true, runId } \| { ok: false, error }` (run already active, no API key, no such resume) |

Progress, results, flag approvals and history status changes are writes to storage that the other side watches. Why not more messages: a message is lost if the panel is closed; a storage record isn't, and `storage.onChanged` is Chrome's own change feed.

Why the panel reads the job directly from the content script instead of going through the background: the panel already knows the tab id, and the background has nothing to add.

### 1.7 The service worker lifetime

Chrome stops an extension service worker after 30 s with no extension events or API calls, and also when a `fetch()` takes more than 30 s to answer. Our calls may take up to 60 s. During a run only, `keepAlive()` calls `browser.runtime.getPlatformInfo()` every 20 s (Chrome's docs: extension API calls reset these timers), and the returned stop function is called when the loop ends. Why not streaming or an offscreen document: this is one timer, and it stops when the run stops, which is what Chrome asks extensions to do.

If the worker dies anyway (Chrome update, crash), the background checks on startup: a `run` still in `tailoring` or `scoring` is set to `failed` with "The run was interrupted. Tailor again." (`recoverInterruptedRun`, unit-tested).

### 1.8 LLM calls

One client, `src/llm/openrouter.ts`, with the base URL `https://openrouter.ai/api/v1` written once and one exported operation:

```ts
chatJson<T>(req: { model; system; user; schema: z.ZodType<T>; temperature; maxTokens },
            opts: { apiKey; fetchFn?: typeof fetch }): Promise<{ value: T; costUsd: number; attempts: number }>
// throws LlmError { message, costUsd, attempts } after the last attempt fails
```

- POST `/chat/completions` with `response_format: { type: "json_schema", json_schema: { name, strict: true, schema: z.toJSONSchema(schema) } }`. Why: both default models support structured output, which makes valid replies far more likely. Zod still validates every reply, because a schema hint is not a guarantee (standard 16).
- Timeout `AbortSignal.timeout(config.CALL_TIMEOUT_MS)` (60 s).
- Failure = network error, timeout, non-2xx, unparseable JSON in `choices[0].message.content`, or a Zod failure. Each failure retries, up to `config.RETRIES` (2), so 3 attempts.
- Cost = `usage.cost` from each response (OpenRouter returns it on every response, in USD credits). The cost of failed attempts that did get a response is added too, because they were billed. `LlmError.costUsd` carries it so the loop still counts it.
- Headers: `Authorization: Bearer <key>`, `Content-Type`, `X-Title: Resume Tailor`. No other place in the code builds an OpenRouter request.
- Error messages never include the key or the request body. 401 becomes "OpenRouter rejected the API key", 402 "Your OpenRouter credits ran out".

| Call | Model | Temperature | Zod schema | Input |
|---|---|---|---|---|
| Tailor | `settings.tailorModel`, default `openai/gpt-4.1-mini` | 0.4 | `TailorReplySchema` | job, base resume JSON, profile's city facts, last guarded version and the scorer's suggestions (rounds 2+) |
| Scorer | `settings.scorerModel`, default `google/gemini-2.5-flash` | 0 | `ScoreReplySchema` | job and `resumeToText(guardedVersion)` only |

```ts
TailorReplySchema = {
  headline; summary; city;
  experience: { id; employer; title; start; end; bullets: { sourceId; text }[] }[];
  skills: { name; closeTo: string | null }[];      // closeTo names the base skill an added one sits next to
  education: { id; school; degree; start; end }[];
}
ScoreReplySchema = { score: int 0..100; suggestions: string[] (max 8) }
```

Why the tailor returns a full resume (and not only the parts it may change): it is the natural shape for the model, and it lets the guard see and record each attempted change to history, which Matvey sees as "The guard reverted …". Why bullets carry `sourceId`: the guard needs to know which base bullet a rewrite came from, so it can revert exactly that bullet.

Why the scorer gets plain text and not JSON: a real screening bot sees parsed text from a PDF. `resumeToText` is the same function `pdf.ts` uses to lay out the PDF, so the scorer judges what the PDF will say.

### 1.9 The honesty guard and the city rule

`guard(base, reply, ctx: { job, profile }) -> { resume: Resume; flags: Flag[]; reverts: string[] }` in `src/honesty.ts`. Pure, no I/O. It builds the result from the base and takes from the reply only what the rules allow:

| Part | What the guard keeps | Spec rule |
|---|---|---|
| Contact, employers, job titles, start/end dates, education (school, degree, dates) | Always the base values. Any difference in the reply is recorded in `reverts`. Experience order stays the base's (chronological). Entries with unknown ids are dropped and recorded. | 2 |
| Bullets, per experience entry | The reply's order and wording, matched by `sourceId` to the base bullets of that entry. A bullet whose `sourceId` is unknown or repeated is dropped. A base bullet the reply left out is appended in its base wording. A bullet that contains a number not in the base resume reverts to its base text. Each case is recorded. | 2, 3 |
| Summary | The reply's text, unless it contains a number not in the base; then the base summary. | 3 |
| Headline | The reply's text. Numbers in it must appear in the base or in the job title (so "Backend Developer II" is fine for that job). Otherwise the base headline. | 3, 6 |
| Skills | Every base skill, in the reply's order; base skills it left out are appended. An added skill (not in the base, compared case-insensitively) is kept only if `closeTo` equals a base skill and it adds no new number; it is then flagged `pending`. Otherwise it is dropped and recorded. | 4 |
| City | `cityFor(job, profile, base.city)`, ignoring the reply's city; a difference is recorded. | 5 |

Numbers: `/\d+(?:[.,]\d+)*/g`, with thousands separators removed (`1,000` = `1000`). The allowed set is every number anywhere in the base resume's text (including dates). Numbers in words ("five") are not caught; the tailor prompt asks for none, and section 9 lists this as a known limit.

`cityFor` in `src/city.ts`: take the job location's first comma segment, drop `(Remote)`, `(Hybrid)`, `(On-site)` and similar, compare case- and accent-insensitively with each of `profile.willingCities`. A match returns the job's city text. No match (including "Remote") returns `base.city`, plus ` · Open to relocation` when `profile.openToRelocation` is on.

### 1.10 The loop

`runLoop(input, deps) -> LoopResult` in `src/loop.ts`, where `deps = { tailor, score, onProgress }` so tests inject fakes.

```
spent = 0; best = null; lastTailorCost = 0; lastScoreCost = 0
for round in 1..MAX_ROUNDS:
  if spent + lastTailorCost > COST_CAP_USD: stop "cost-limit"
  onProgress(round, "tailoring", spent)
  reply = tailor(job, base, previousGuarded, suggestions)        # retries inside chatJson
  spent += reply.cost; lastTailorCost = reply.cost
  guarded = guard(base, reply.value, ctx)
  if spent + lastScoreCost > COST_CAP_USD: stop "cost-limit"
  onProgress(round, "scoring", spent)
  s = score(job, guarded.resume); spent += s.cost; lastScoreCost = s.cost
  if best is null or s.score > best.score: best = { guarded, s, round }
  onProgress(round, "scored", spent, s.score)
  if s.score >= TARGET_SCORE: stop "target-reached"
stop "best-of-rounds"
on LlmError: spent += err.costUsd; stop "failed" (best kept if any)
```

- Why the cost check uses the last cost of the same kind of call: OpenRouter only tells us the cost after a call, so "stop at $0.10" needs a forecast to avoid overshooting. With the default models one round costs well under a cent, and the forecast keeps the total at or under $0.10. A unit test proves the total never exceeds the cap with scripted costs.
- Why the caps are checked in code and not trusted to the models: rule 1 says stop "even if the tailor or the scorer asks for more rounds". Neither model's reply has a field that could ask.
- Ties keep the earlier round. The next round's tailor gets the latest guarded version and the latest suggestions, so it improves on what the scorer just saw.

### 1.11 Prompts

Plain text in `src/prompts/`, imported with Vite's `?raw`, filled with `{{job}}`, `{{resume}}` style placeholders by `tailor.ts` and `scorer.ts`. They state goals, not steps (standard 15).

- **`tailor.txt`.** You are a careful career coach. Goal: make this resume pass an automated screener for this job while staying something the candidate can defend in an interview. Use the job's language for things the candidate really did. Make the headline match the job title. Rewrite the summary for this job. Reword and reorder bullets so the most relevant experience comes first. Order skills by relevance to the job. You may add a skill only when it sits close to one the candidate has, and you must name that skill in `closeTo`. Employers, titles, dates and education are facts: copy them. Add no numbers that aren't already there. When the screener's suggestions ask for something the candidate hasn't done, skip it. Return JSON in the given schema.
- **`scorer.txt`.** You are the automated HR/ATS screening bot for this job. Goal: score from 0 to 100 how likely this resume is to pass your screen: title match, location fit, required skills and keywords, seniority, relevance of experience. Then list up to 8 concrete changes that would raise the score without inventing experience (rewording, surfacing, reordering, using the job's terms). Return JSON in the given schema.

The rules in the prompts are hints that save rounds. The guard is the guarantee.

### 1.12 Reading jobs

```ts
interface SiteAdapter {
  site: "linkedin" | "greenhouse" | "lever";
  matches(url: URL): boolean;
  canonicalUrl(url: URL): string;      // the key for history
  read(doc: Document, url: URL): JobPosting | null;
}
```

| Site | Matches | Canonical URL | How it reads |
|---|---|---|---|
| LinkedIn | `www.linkedin.com/jobs/view/<id>`, and `/jobs/search/` or `/jobs/collections/` with `currentJobId` | `https://www.linkedin.com/jobs/view/<id>/` | Selectors for the job details pane (title, company, location, description). LinkedIn is a single-page app, so it reads when asked, not on load. |
| Greenhouse | `boards.greenhouse.io/<co>/jobs/<id>`, `job-boards.greenhouse.io/<co>/jobs/<id>` | origin + path, no query | JSON-LD `JobPosting` first, then selectors |
| Lever | `jobs.lever.co/<co>/<uuid>` | origin + path without `/apply` | JSON-LD first, then selectors |

Why JSON-LD first: it is the structured data job sites publish for search engines, and it changes far less often than CSS class names. Why selectors as a fallback: not every page has it. `sites/jsonld.ts` and `sites/text.ts` are public shared modules, not private helpers borrowed across adapters (standard 8). An adapter returns `null` when the title or company is empty or the description is under `config.MIN_DESCRIPTION_CHARS` (200), which turns into the "Couldn't read this job" message.

The fixtures in `tests/fixtures/pages/` are trimmed copies of each site's job page structure (the elements and JSON-LD the adapter reads, plus some noise), with a made-up company and job. Before writing each adapter, the implementer opens one public job page per site in Chrome and confirms the selectors against the live DOM; Matvey repeats that in the phase 3 browser check.

Content scripts: each `*.content.ts` is `defineContentScript({ matches, main: () => serveJobReads(adapter) })`. The manifest's `host_permissions` cover the three sites and `https://openrouter.ai/*`; with them the panel can read the active tab's URL without the broad `tabs` permission.

Pasting: the paste form takes title, company, location and the description. It builds a `JobPosting` with `site: "pasted"`; if the active tab is a matched job page its canonical URL is used, otherwise `pasted:<hash of the text>`.

### 1.13 Picking the base resume

`pickBaseResume(job, resumes) -> { resumeId, reason }` in `src/pick.ts`, local and free. Score = 3 × (words shared by the resume headline and the job title) + 2 × (resume skills found in the job text as whole words, case-insensitive) + 1 × (distinct non-stop-words shared with the bullets). Highest wins; ties go to the first resume. Reason: `Closest match: 9 of your skills appear in the job (TypeScript, Node.js, PostgreSQL)`.

Why local and not an LLM call: it is instant, deterministic, testable, costs nothing, and Matvey can switch anyway. If it often picks wrong, an LLM pick is a small later change.

### 1.14 The result, approvals and the PDF

- `listChanges(base, tailored)` in `src/changes.ts` returns typed changes: headline, summary, city, bullet reworded (before/after), bullets reordered, skills reordered, skill added. `ResultView` shows the base and the tailored version side by side (stacked when the panel is narrower than 560 px), with word-level highlights from `diffWords` in the `diff` package. Why a library: word diffs are easy to get subtly wrong, and `diff` is small and standard.
- Below: the score, the remaining gaps (the best round's suggestions), the total cost, "The guard reverted" (the `reverts`), and one row per flag: `PostgreSQL (close to MySQL)` with Approve and Remove.
- The score shown was measured with the pending skills in. If Matvey removes one, the panel says "Scored before you removed 1 skill". Why no automatic re-score: it would cost money he didn't ask to spend.
- `approval.ts`: `setFlag(record, flagId, status)`, `pendingCount(record)`, and `resumeForPdf(record): Resume | null`, which returns `null` while any flag is pending and otherwise drops the removed skills. Rule 4 lives here, not in the button's `disabled`.
- `pdf.ts`: `buildPdf(resume): Promise<Uint8Array>` with pdf-lib, one column, Helvetica (one of pdf-lib's standard fonts, so no font embedding), A4 (`config.PDF_PAGE_SIZE`; section 10, decision 4), text that a screener can select and parse: name, headline, contact line, Summary, Experience, Skills, Education, wrapping lines and adding pages as needed. Characters outside WinAnsi (the standard fonts' character set) are mapped to plain equivalents (smart quotes, dashes, bullets) before drawing. `pdfFileName("Matvey Dubrovsky", "Sr. Backend Developer (Remote)")` returns `Matvey_D_Sr_Backend_Developer_Remote.pdf`: the first word of the name, the first letter of the last word, and the job title with every run of non-letters and non-digits turned into `_`.
- Download: a Blob URL and an `<a download>` click in the panel. Why: no `downloads` permission needed.

### 1.15 Side panel screens

A header in Navy with "Resume Tailor", a tab bar (Job, Resumes, History, Settings), and one Action button per screen at most (BRAND). Plain CSS with variables, `prefers-color-scheme` for light and dark, 8 px radius, no shadows, Inter 400/600, JetBrains Mono for scores, costs and round numbers, all from `@fontsource`.

| Screen | Contents | The one Action button |
|---|---|---|
| Job | Setup notice if there is no API key or no resume (links to the tab). Otherwise the job (title, company, location), the state badge, the picked resume with reason and switch, progress `Round 3 of 5: 74/100` and `Cost: $0.034`, then `ResultView` | Tailor / Tailor again / Download PDF, depending on the state |
| Resumes | List of base resumes (label, headline, city). `ResumeForm`: label, contact, headline, city, summary, experience entries with bullets (add, remove, move up/down), skills (one per line), education | Save |
| History | One row per job: company, job title, date, score, resume used, cost, status select (tailored, applied, rejected). Clicking a row opens its result in the Job screen | none |
| Settings | Profile: name, email, phone, city, LinkedIn URL, willing cities (one per line), open to relocation. Settings: API key (password field, "Stored only in this browser"), tailor model, scorer model, with defaults filled in | Save (refuses with "The tailor and the scorer must be different models" when equal) |

Why React state and no form or state library: the forms are small, and standard 10 says the platform's own way first.

### 1.16 Tooling and checks

- `package.json` scripts: `dev` (`wxt`), `build` (`wxt build`), `postinstall` (`wxt prepare`), `prepare` (`husky`), `lint`, `format`, `format:check`, `typecheck` (`tsc --noEmit`), `test`, `test:coverage`, `e2e:install` (`playwright install chromium`), `e2e` (`wxt build && playwright test`), `check` (the five in order from PROCESS), `live` (`vite build --config vite.live.config.ts && node --env-file=.env .output/live/live.mjs`).
- Why `live` builds first: the prompts are `.txt` files imported with `?raw`, which only Vite understands. A Vite SSR build of `scripts/live.ts` handles that, and plain `node --env-file` then runs it and reads `.env` with no extra package. npm passes `-- --job …` to the last command. npm runs scripts through `cmd.exe` on Windows, where `&&` works.
- ESLint (flat config, `typescript-eslint` strict type-checked): `no-explicit-any`, `consistent-type-assertions: { assertionStyle: "never" }` (bans `as` casts; `as const` stays allowed), `no-console` (off only in `scripts/`), `no-restricted-properties` for `storage.sync`, `no-restricted-imports` per 1.2, `import-x/no-cycle`, `react-hooks`.
- Vitest: `WxtVitest()` from `wxt/testing`, which gives a fake `browser` with in-memory storage, `happy-dom` for the DOM, coverage with `@vitest/coverage-v8`, `thresholds.lines: 80`, `include: ["src/**"]`. Why `src/**`: the logic lives in `src`, and the React screens are covered by Playwright. This scope is set in phase 1, not later to get green (section 10, decision 8, still to confirm).
- Playwright: a fixture in `tests/helpers/extension.ts` launches Chromium with `--load-extension=.output/chrome-mv3` in a persistent context, reads the extension id from the service worker URL, opens `chrome-extension://<id>/sidepanel.html?tabId=<job tab id>` in a tab, and routes `https://openrouter.ai/api/v1/chat/completions` to `tests/helpers/llmStub.ts`, and each job site's URL to its HTML fixture. Why `?tabId=`: Playwright can't open the real side panel, so the panel page needs to be told which tab is "the job"; without the parameter it uses the active tab of its own window, as in real use.
- `tests/helpers/llmStub.ts` builds OpenRouter-shaped responses (`choices[0].message.content`, `usage.cost`) from a script such as `[tailor(ok), score(72, cost 0.002), tailor(ok), score(85)]`, telling tailor from scorer calls by the `model` field. The same helper is used by unit tests (as a `fetchFn`) and by e2e tests (as a route handler). No test ever calls a real model.

## 2. End-to-end tests

| File | What it proves |
|---|---|
| `smoke.spec.ts` | The panel loads with the header and four tabs; a `fetch` run inside the service worker to OpenRouter is answered by the stub (proves the routing the later tests rely on) |
| `settings.spec.ts` | Same model for both is refused with the message; a save persists after reload; `chrome.storage.sync` stays empty |
| `resumes.spec.ts` | Create, edit and delete a resume; a new resume is prefilled from the profile |
| `read-job.spec.ts` | On each site's fixture the panel shows title, company, location, the picked resume, the reason, and the switch; an unreadable page shows the message and the paste form, and pasting leads to Ready |
| `run.spec.ts` | Target reached: labels appear in order, cost shows, result has highlights, flag approve leads to PDF ready, download has the right file name and starts with `%PDF`. Best of 5 rounds: 10 calls, best score kept. Cost limit reached: stops before a call would pass $0.10. Failed: invalid JSON 3 times, `Failed` and the error, the stub saw exactly 3 calls |
| `history.spec.ts` | A finished run makes one row; status can be set to applied; reopening the job's URL shows the record and "Tailor again", and no call reaches the stub until it is clicked |

## 3. How each spec point is checked

| Spec point | Checked by |
|---|---|
| Step 1, read the job; paste fallback | `sites/*.test.ts` on the fixtures; `read-job.spec.ts` |
| Step 2, pick a base resume, reason, switch | `pick.test.ts`; `read-job.spec.ts` |
| Steps 3–5, tailor, score, repeat | `tailor.test.ts`, `scorer.test.ts`, `loop.test.ts`; `run.spec.ts`; one `npm run live` per phase 4–6 |
| Step 6, the result | `changes.test.ts`; `run.spec.ts` |
| Step 7, the PDF and its name | `pdf.test.ts` (file name, page count, text extracted with `unpdf` contains every section); `run.spec.ts` |
| Step 8, history | `storage.test.ts`; `history.spec.ts` |
| Retries ×2, then stop with the best so far | `openrouter.test.ts`, `loop.test.ts`; `run.spec.ts` Failed |
| Known URL shows the record, no run | `history.spec.ts` |
| Rule 1, target and caps | `loop.test.ts`: stops at the first round ≥ 80; exactly 5 rounds; total cost never above $0.10 with scripted costs |
| Rule 2, no invented history | `honesty.test.ts`: changed employer, title, dates, degree, school, an invented entry, all reverted and recorded |
| Rule 3, no invented numbers | `honesty.test.ts`: a new `40%`, `$2M`, `12` in a bullet, the summary and a skill; `1,000` vs `1000`; a number from the job title in the headline |
| Rule 4, close skills with approval | `honesty.test.ts` (no `closeTo` or a bad one is dropped, a good one is flagged); `approval.test.ts` (`resumeForPdf` is `null` while pending) |
| Rule 5, the city rule | `city.test.ts`: on the list, not on the list with relocation on and off, "Remote", "(Hybrid)", accents, case; `honesty.test.ts`: the tailor's city is overridden |
| Rule 6, headline may change | `honesty.test.ts` |
| Rule 7, the key stays local | `openrouter.test.ts` (key only in the header, only to the base URL, not in error messages); ESLint `storage.sync` and `no-console`; `settings.spec.ts` |
| Rule 8, different models | `model.test.ts`, `storage.test.ts` (`saveSettings` throws); `settings.spec.ts` |

## 4. Phase 1: Skeleton, checks and storage

The project scaffold, every check wired, the data model, storage, and an empty branded side panel.

Build:
- WXT + React 18 + TypeScript strict; `wxt.config.ts` with the `sidePanel` and `storage` permissions, host permissions for the three sites and OpenRouter, and the side panel entry. `background.ts` sets `openPanelOnActionClick`.
- ESLint, Prettier, Vitest, Playwright, Husky as in 1.16; `.env.example`; a short README (what it is, install, run, check).
- `src/config.ts`, `src/model.ts`, `src/storage.ts`, `src/format.ts`.
- Side panel shell: header, tab bar with four empty screens, brand CSS, fonts.
- `tests/helpers/extension.ts`, `tests/helpers/llmStub.ts` (the reply builders), `tests/helpers/factories.ts`, `tests/fixtures/resumes/alex-rivera.json` (fictional).

Success criteria:
- [ ] `npm install` succeeds on Windows and installs the Husky hook (`.husky/pre-commit` runs `npm run check`).
- [ ] `npm run e2e:install` installs Chromium.
- [ ] `npm run build` writes `.output/chrome-mv3/manifest.json` with `side_panel`, `permissions` `["sidePanel", "storage"]` and the four host permissions, and no `tabs`, `downloads` or `<all_urls>`.
- [ ] `model.test.ts`: valid records parse; a `Settings` with equal models fails; a resume missing a bullet id fails.
- [ ] `storage.test.ts`: each record round-trips through the fake browser; a missing key returns its default; a malformed stored value throws a clear error; `saveSettings` with equal models throws; `findHistoryByUrl` and `setHistoryStatus` work; `watchRun` fires on change.
- [ ] `format.test.ts`: `formatCost(0.0344)` is `$0.034`; `formatDate("2026-12-02T10:00:00Z")` is `2 Dec 2026`; `scoreTone` gives pass at 80, close at 60 and 79, low at 59.
- [ ] `smoke.spec.ts` passes (panel shell, and the stub answers a `fetch` made inside the service worker).
- [ ] Browser check: `npm run dev`, click the toolbar icon, the side panel opens with the Navy header and four tabs, and follows the system's light and dark setting. Checked with a Playwright screenshot of the built panel in light and dark; the manual toolbar click is still for Matvey.
- [ ] `npm run lint` fails on a scratch file containing `const x: any = 1`, `y as string` and `chrome.storage.sync.get()` (then the file is deleted).
- [ ] `npm run check` passes

## 5. Phase 2: Resumes, profile and settings

Build:
- `ResumeForm` and `ResumesScreen` (list, create, edit, delete; new resumes prefilled from the profile).
- `SettingsScreen` with the profile and the settings sections; defaults from `config.ts`; refusing equal models.
- `useStored` hook over the `watch*` functions.
- Job screen setup notice when the API key or resumes are missing.

Success criteria:
- [ ] `storage.test.ts` extended: deleting a resume leaves the others; saving a profile keeps the willing cities' order.
- [ ] `resumes.spec.ts` and `settings.spec.ts` pass (section 2).
- [ ] A resume form with an empty employer or an experience entry with no bullets shows a field error and doesn't save.
- [ ] Browser check: enter the fictional profile and one resume for Alex Rivera; close and reopen the panel; everything is still there. In the service worker console, `chrome.storage.sync.get()` returns `{}`. Covered by `settings.spec.ts` and `resumes.spec.ts` in the built extension (reload keeps data, `storage.sync` is empty, the key is a password field and is not in the panel console); the worker console and a manual pass are still for Matvey.
- [ ] Browser check: the API key field is a password field and the key appears nowhere in the panel's or the worker's console. Covered by `settings.spec.ts` and `resumes.spec.ts` in the built extension (reload keeps data, `storage.sync` is empty, the key is a password field and is not in the panel console); the worker console and a manual pass are still for Matvey.
- [ ] `npm run check` passes

## 6. Phase 3: Reading the job and picking a resume

Build:
- `sites/types.ts`, `jsonld.ts`, `text.ts`, the three adapters, `index.ts`, `serve.ts`, the three content scripts.
- `tests/fixtures/pages/`: `greenhouse-job.html`, `lever-job.html`, `linkedin-job-view.html`, `linkedin-job-search.html` (with `currentJobId`), `greenhouse-no-jsonld.html`, `broken-job.html`.
- `tests/fixtures/jobs/`: `backend-developer-berlin.json`, `frontend-engineer-remote.json`, `data-engineer-telaviv.json` (made-up companies).
- `src/pick.ts`, `src/messages.ts`; `useActiveJobTab`; `PasteJobForm`; the Job screen's Reading job and Ready states; the history lookup (showing a stored record and "Tailor again" is wired here; records appear in phase 5).

Success criteria:
- [ ] `linkedin.test.ts`, `greenhouse.test.ts`, `lever.test.ts`: each fixture yields the exact title, company, location and a description that keeps its paragraph breaks and bullets; `matches` and `canonicalUrl` cover every URL form in 1.12 and reject other paths on the same host (for example a Lever company list page); the no-JSON-LD fixture still reads through selectors; the broken fixture returns `null`.
- [ ] `jsonld.test.ts`: finds a `JobPosting` inside an `@graph` and in an array, and ignores other types.
- [ ] `pick.test.ts`: with a backend and a frontend resume, a backend job picks backend and the reason names matching skills; ties go to the first; one resume is always picked with a reason.
- [ ] `messages.test.ts`: valid messages parse, unknown types fail.
- [ ] `read-job.spec.ts` passes (section 2).
- [ ] Browser check: on one real public job page on each of Greenhouse, Lever and LinkedIn, the panel shows the right title, company and location. Any selector that needed changing is fixed in the adapter and its fixture. Checked offline: the Greenhouse and Lever adapters read a real public page saved from the web (title, company, location and description correct). LinkedIn could not be checked: the public page is behind an anti-bot wall and the signed-in selectors need Matvey's account. Still for Matvey.
- [ ] `npm run check` passes

## 7. Phase 4: The engine (OpenRouter client, tailor, scorer, guard, loop)

Everything below the side panel, runnable from the command line. No UI in this phase.

Build:
- `llm/openrouter.ts`, `prompts/tailor.txt`, `prompts/scorer.txt`, `tailor.ts`, `scorer.ts`, `resumeText.ts`, `city.ts`, `honesty.ts`, `loop.ts`, `changes.ts`.
- `scripts/live.ts`, `vite.live.config.ts`; it loads a job fixture, `tests/fixtures/resumes/alex-rivera.json` and a fictional profile, takes the models from `TAILOR_MODEL` and `SCORER_MODEL` or the defaults, and prints each round, the final outcome, the reverts, the flags and the total cost.

Success criteria:
- [ ] `openrouter.test.ts` (with the stub as `fetchFn`): a good reply returns the value, the cost and 1 attempt; bad JSON, a schema failure, a 500 and a timeout each retry and succeed on attempt 3; three failures throw `LlmError` with the summed cost and 3 attempts; the request goes to `https://openrouter.ai/api/v1/chat/completions` with `Bearer <key>` and `response_format` set; the key is never in an error message; 401 gives "OpenRouter rejected the API key".
- [ ] `tailor.test.ts` and `scorer.test.ts`: the prompt contains the job and the resume; rounds 2+ include the suggestions; the scorer's input contains no base resume and no JSON; models and temperatures come from the arguments and config.
- [ ] `city.test.ts` and `honesty.test.ts`: every case listed for rules 2–6 in section 3, plus decision 1: a reply that leaves out a base bullet still has it (base wording, at the end of its entry), and a bullet with an unknown or repeated `sourceId` is dropped, so each entry always has exactly as many bullets as its base.
- [ ] `loop.test.ts`: stops at the first round ≥ 80 (round 2 of a 72, 85, 90 script makes 4 calls); 5 rounds of 70 give "best-of-rounds" with 10 calls; costs of 0.03 per call stop at "cost-limit" with a total ≤ 0.10; a forecast that would cross the cap stops before the call; failure in round 3 returns "failed" with round 2's best and its cost included; failure in round 1 returns "failed" and no best; `onProgress` sees tailoring, scoring and scored for each round in order.
- [ ] `changes.test.ts`: each change kind is detected; an unchanged resume gives no changes.
- [ ] `resumeText.test.ts`: every section appears in order; the location line includes "Open to relocation" when set.
- [ ] `npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json` with a real key in `.env` prints each round as `Round 1 of 5: 71/100  $0.004`, then the outcome and the total cost, which is at most `$0.100`. Run at most 3 times this phase. Not run: there is no OpenRouter key on this machine. The script builds and runs; Matvey runs it with his key.
- [ ] `npm run live` without `.env` fails with "OPENROUTER_API_KEY is missing in .env", not a stack trace.
- [ ] `npm run check` passes

## 8. Phase 5: Running it from the side panel

Build:
- `background.ts`: the `start-run` handler, `keepAlive` during the run, writing the `run` record on each progress step, writing the history record at the end, `recoverInterruptedRun` on startup.
- `src/keepalive.ts`, `src/runState.ts`, `src/approval.ts`.
- Job screen: progress (`Round 3 of 5: tailoring`, `Round 3 of 5: 74/100`, `Cost: $0.034`), the outcome header, `ResultView` (side by side, highlights, gaps, cost, reverts, flags with Approve and Remove), `StateBadge`.

Success criteria:
- [ ] `runState.test.ts`: every row of the states table maps to its label and tone, including `1 skill needs your approval` vs `2 skills need your approval`.
- [ ] `approval.test.ts`: approving and removing update the flag; `resumeForPdf` is `null` with one pending flag, drops removed skills, keeps approved ones.
- [ ] `background` logic (the handler, as a function taking its deps): refuses a second run while one is active; refuses without an API key; writes a history record when a version exists and none when round 1 failed; `recoverInterruptedRun` turns `tailoring` into `failed` with the message and leaves finished runs alone.
- [ ] `keepalive.test.ts` (fake timers): calls the API every 20 s and stops when told.
- [ ] `run.spec.ts` passes for Target reached, Best of 5 rounds, Cost limit reached and Failed (section 2), up to the approval step.
- [ ] `run.spec.ts`: clicking Remove on a flag makes no call to the stub, keeps the same score, and shows "Scored before you removed 1 skill".
- [ ] Browser check: with a real key on a real job page, Tailor shows each round live; closing the panel mid-run and reopening it shows the current round; the run finishes; the result shows highlights and any flags. At most 3 real runs this phase. Not done: there is no OpenRouter key on this machine. The same flow runs end to end in `run.spec.ts` with the model stubbed; the closing and reopening of the panel is still for Matvey.
- [ ] `npm run check` passes

## 9. Phase 6: The PDF and history

Build:
- `src/pdf.ts` and the Download PDF button.
- `HistoryScreen`: the table, the status select, opening a record; "Tailor again" for a known URL starts a new run that replaces the record (status back to tailored).
- `docs/STATUS.md` brought fully up to date; the README's run section.
- The whole-branch review against `main` (PROCESS: Implementing).

Success criteria:
- [ ] `pdf.test.ts`: `pdfFileName` for `Matvey Dubrovsky` + `Backend Developer` is `Matvey_D_Backend_Developer.pdf`, and handles punctuation, extra spaces, a one-word name and non-Latin-1 characters; `buildPdf` of the fixture resume loads back in pdf-lib with 1 page of A4 size (595.28 × 841.89 pt) and Helvetica as its only font, and a resume with 40 bullets gives 2+ pages; `unpdf` extracts text containing the name, the headline, every employer, every bullet and every skill; smart quotes and en dashes don't throw.
- [ ] `run.spec.ts` extended: after approving every flag the badge is `PDF ready`, the download is named `Alex_R_Backend_Developer.pdf` and its first bytes are `%PDF`; with one flag pending there is no Download button.
- [ ] `history.spec.ts` passes (section 2).
- [ ] Browser check: a real run's PDF opens in Chrome's viewer, reads cleanly, and its text can be selected and copied in order. Covered by e2e here (the download is named correctly and starts with `%PDF`; the History row shows the date and the cost in the right format); a look at a real run is still for Matvey.
- [ ] Browser check: the History tab shows the date as `2 Dec 2026` style and the cost as `$0.0xx`. Covered by e2e here (the download is named correctly and starts with `%PDF`; the History row shows the date and the cost in the right format); a look at a real run is still for Matvey.
- [ ] One `npm run live` run still passes as in phase 4. Not run: no OpenRouter key on this machine.
- [ ] The whole-branch review is done and its findings are fixed or reported.
- [ ] `npm run check` passes

## 10. Decisions

These are choices the spec leaves open. Each is cheap to change now and costly later.

### Decided by Matvey (2 Dec 2026)

1. **Bullets are reworded and reordered, never added or dropped.** Spec step 3 says "the wording and order of bullets". A coach might drop an irrelevant bullet, but the tailor may not: every base bullet reaches the tailored resume. Why: a dropped bullet is a silent loss Matvey would have to spot in the diff, and keeping all of them keeps the guard simple (one tailored bullet per base bullet, matched by `sourceId`). Enforced in `honesty.ts` (1.9: a base bullet the reply left out is appended in its base wording; an unknown or repeated `sourceId` is dropped) and tested in `honesty.test.ts`.
2. **The $0.10 cap is enforced by forecasting each call's cost from the previous call of the same kind, so a run never goes over.** Before each tailor call the loop stops if `spent + lastTailorCost > $0.10`; before each scorer call, if `spent + lastScoreCost > $0.10`. Why: OpenRouter reports a call's cost only after it finishes, so "stop once ≥ $0.10" would overshoot by up to one call. Round 1 has no previous cost, so it always runs; with the default models a round costs well under a cent. Enforced in `loop.ts` (1.10) and tested in `loop.test.ts` (phase 4).
3. **Removing a flagged skill doesn't trigger a paid re-score.** The score shown is the one measured with the pending skills in; after a removal the panel says "Scored before you removed 1 skill". Why: a re-score spends money Matvey didn't ask to spend, and removing one close skill usually moves the score only a little. Implemented in `ResultView` (1.14) and checked in `run.spec.ts` (phase 5): after Remove, no call reaches the stub and the note appears.
4. **The PDF uses A4 and Helvetica.** Matvey applies mostly in Europe and Israel, where A4 is the standard. Helvetica is one of pdf-lib's standard fonts, built into every PDF reader and parsed by every screener, so nothing is embedded. The page size is `PDF_PAGE_SIZE` in `config.ts` (pdf-lib's `PageSizes.A4`, 595.28 × 841.89 pt), so switching to US Letter later is one line. Tested in `pdf.test.ts` (phase 6).

### Still to confirm

5. **"Tailor again" replaces the history record** (one row per job), resetting its status to tailored. Its cost is that run's cost, not a running total.
6. **A failed run with no scored version is not saved to history.** A failed run with one is saved, with outcome Failed.
7. **The base resume is picked locally, by keyword overlap**, not by an LLM call.
8. **Unit-test coverage counts `src/**`**; the React screens are covered by Playwright. Including `entrypoints/` would need React Testing Library and many more component tests.
9. **Numbers written as words are not caught by the guard** ("doubled", "five"). The tailor prompt asks for none; catching them reliably needs a word list that will still miss some.
10. **Contact details live on each resume**, prefilled from the profile, because the spec lists them on the resume form.
