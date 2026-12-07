# Plan: Improvements

This plan builds the seven improvements in `docs/IMPROVEMENTS.md` on top of build 1 (Tailor), using the rules in `docs/CODE_STANDARDS.md` and the workflow in `docs/PROCESS.md`. It runs in 6 phases on the branch `build/improvements`, cut from `build/tailor` (decision 1). Each phase builds on the last where it says so, adds its own tests, leaves `npm run check` green, is reviewed by a fresh subagent and is committed. Nothing from build 2 (Autofill) is in here.

When it's done, Matvey can: turn on a debug switch and see every model call (time, tokens, cost, the raw reply) and every page read (which step found what); run a tailoring that no longer dies on a harmless format slip and takes measurably less time per call; pick models from a list with prices; open LinkedIn and get either the job or a precise reason with a "Read again" that visibly does something; click "Allow on all sites" once and tailor from any careers page; and import a PDF, a DOCX or pasted text as a base resume that he checks before saving. The honesty rules are not touched: code still guarantees them.

## 0. Before phase 1

- Read section 9, "Decisions", before approving. Everything in it is built as proposed unless you say otherwise.
- `git switch build/tailor`, then `git switch -c build/improvements`.
- Apply the `docs/SPEC.md` edits listed in `docs/IMPROVEMENTS.md`, add the new build to the table in `AGENTS.md` ("3. Improvements", brief `docs/IMPROVEMENTS.md`, plan `docs/PLAN_IMPROVEMENTS.md`), and update `docs/TECH_STACK.md` (new permissions, two packages, the debug log). Commit them as the first commit. Why first: the docs are the requirements, and the code must be built against the updated ones.

## 1. What the first runs showed, and what that means

Reading the code against your five problems gives these causes. They are findings from the code, not yet confirmed on your machine; phase 1 builds the tools that confirm them, which is why debug mode comes first.

| Your problem | What the code does today | Likely effect |
|---|---|---|
| "Reply did not match the expected format" | `ScoreReplySchema` rejects the whole reply for 9 suggestions (`max(8)`) or a score of `78.5` (`int()`). Any text around the JSON, such as a code fence, also fails. `SCORER_MAX_TOKENS` is 1000 and the default scorer, `gemini-2.5-flash`, is a reasoning model whose thinking counts against that limit, so the JSON can be cut off. The scorer runs at temperature 0, so each of the 2 retries sends the identical request and gets the identical failure. The request doesn't force OpenRouter to pick a provider that supports `json_schema`, so a provider may ignore the schema. | A harmless slip kills the run after 3 identical failures, and the message doesn't say which cause it was. |
| LinkedIn "can't read" | `serveJobReads` answers once, immediately. LinkedIn is a single-page app: after you click another job, the URL changes before the job pane is redrawn, so the first read finds nothing. `LIST_PATH` only knows `/jobs/search/` and `/jobs/collections/`, not `/jobs/search-results/`. Any failure, including "no content script on this tab", shows the same sentence. | Reads fail on a half-drawn pane and on newer URLs, with no way to tell why. |
| "Read again does nothing" | It re-runs the read, which fails again within milliseconds with the same text, so the screen looks unchanged. | It feels dead. |
| Speed | Each round is 2 sequential calls. The tailor returns the whole resume, including employers, titles, dates and education that the guard overwrites anyway. Reasoning models think before they answer. The retries above triple the time of a failing call. | About a quarter of the tailor's output is wasted. The rest is model choice. |
| Other sites | Manifest `host_permissions` list three sites, and `entrypoints/` has one content script per site. | Nothing runs on a careers page. |

## 2. Design

### 2.1 New and changed modules

```
src/
  config.ts          + DEBUG_LOG_MAX (50), DEBUG_REPLY_CHARS (3000), READ_WAIT_MS (4000),
                       REASONING_EFFORT ("minimal"), IMPORT_MAX_CHARS, ANY_SITE_ORIGINS, model suggestions limit
  model.ts           + Settings.debug, CallTrace, ReadReport, DebugEntry, ResumeImportSchema,
                       lenient ScoreReplySchema, slimmer TailorReplySchema, Site "generic"
  llm/openrouter.ts  + onCall trace, JSON extraction, finish_reason, retry feedback,
                       provider.require_parameters, reasoning, listModels()
  storage.ts         + debugLog record: getDebugLog, appendDebugEntry, clearDebugLog, watchDebugLog
  messages.ts        ReadJobReply failure carries a code and a ReadReport
  readJob.ts         new: readJobFromTab(): ask the tab, inject the script if it isn't there, retry once
  access.ts          new: hasAllSitesAccess(), requestAllSitesAccess(), revokeAllSitesAccess()
  debug.ts           new: the trace sink and the plain-text report the Debug tab copies
  importResume.ts    new: text -> draft Resume via one LLM call, ids and number check in code
  resumeSource.ts    new: File | pasted text -> plain text (PDF, DOCX, txt)
  sites/generic.ts   new: the adapter for any other https page
  sites/serve.ts     waits for the page (READ_WAIT_MS) and returns a ReadReport
  sites/linkedin.ts  broader URLs and selectors, a report of what each probe found
  honesty.ts         builds the resume from the base and the reply's bullets, skills, headline, summary
entrypoints/
  generic.content.ts new: runtime-registered content script, injected on demand, never automatic
  sidepanel/screens/DebugScreen.tsx   new tab, shown only when debug is on
  sidepanel/screens/SettingsScreen.tsx  + debug switch, "Allow on all sites", model suggestions
  sidepanel/screens/ResumesScreen.tsx   + Import
  sidepanel/components/ImportResume.tsx new
```

Dependencies stay one-way as in `PLAN.md` section 1.2. Two rules carry over:

- Engine files (`src/llm/**`, `tailor.ts`, `scorer.ts`, `honesty.ts`, `city.ts`, `loop.ts`) and the new `importResume.ts` never import `wxt/*` or `storage`. The trace leaves the OpenRouter client through a callback (`opts.onCall`), and the background or the panel decides to write it. Why: the engine still runs under Node in `npm run live`, and `live.ts` uses the same callback to print timings.
- `importResume.ts` is added to `engineFiles` in `eslint.config.js`. That tightens a rule; it doesn't loosen one.
- `readJob.ts`, `access.ts` and `resumeSource.ts` may import `wxt/browser`, like `storage.ts` does. Each takes its browser calls as parameters, so unit tests don't need Chrome.

### 2.2 Debug mode

- **Switch:** `Settings.debug: boolean`, default `false`. `SettingsSchema` gives it `.default(false)`, so settings saved before this build still load.
- **What is recorded** (only while the switch is on), as `DebugEntry`s in one new storage record `debugLog` (newest first, at most `DEBUG_LOG_MAX` = 50, so storage can't grow without end):

```ts
CallTrace = {
  kind: "call"; at: string;                 // ISO
  purpose: "tailor" | "scorer" | "import";
  model: string; attempt: number;           // 1..3
  ms: number;                               // wall time of this attempt
  status: number | null;                    // HTTP status, null for timeout or network
  finishReason: string | null;              // "stop", "length", ...
  promptTokens: number | null; completionTokens: number | null; reasoningTokens: number | null;
  costUsd: number;
  outcome: "ok" | "http-error" | "timeout" | "network" | "bad-json" | "bad-format" | "truncated";
  detail: string;                           // the Zod issue or the error message, never the request
  reply: string;                            // failed calls only: the first DEBUG_REPLY_CHARS of the model's text
}
ReadReport = {
  kind: "read"; at: string; url: string;
  adapter: "linkedin" | "greenhouse" | "lever" | "generic" | null;
  script: "answered" | "injected" | "missing";
  waitedMs: number;
  probes: { name: string; found: number; chars: number }[];   // e.g. "#job-details" found 1, 5120 chars
  outcome: "read" | "empty" | "too-short" | "not-a-job";
}
```

- **What is never recorded:** the API key, the request body (it holds the whole resume and the job), headers. A unit test serializes every trace the client can produce and asserts that neither the key nor a string from the resume appears. This is rule 10 in the updated SPEC, and standard 14: code, not a promise.
- **What a `ReadReport` holds:** counts and lengths, never page text. Why: Matvey will paste it to a coding agent to fix a LinkedIn selector, and a signed-in LinkedIn page contains his personal data, which must not reach the repo or a fixture. Class names and counts are enough to write a fictional fixture by hand.
- **The Debug tab** exists only while the switch is on: a table of the latest calls (time, purpose, model, attempt, ms, tokens, cost, outcome), a table of the latest page reads, "Copy report" (plain text from `debug.ts`, ready to paste into a chat), and "Clear log".
- **Round timing:** the Job screen shows `Round 3 of 5: 74/100 · 31 s` when debug is on. Why only then: BRAND's tone is short, and seconds are for finding problems.
- **Who writes:** the background writes call traces (it runs the loop), the panel writes read reports (it receives them). Two contexts doing read-modify-write on the same record can lose an entry in a race. For a debug log that is acceptable, and the plan says so instead of adding a lock.

### 2.3 Replies that parse (item 3)

All in `src/llm/openrouter.ts` and the schemas in `src/model.ts`. Why each:

| Change | Why |
|---|---|
| Find the JSON in the text: take the first balanced `{...}` after removing a code fence | Models wrap JSON in fences or add a sentence; that is not a wrong answer. |
| `ScoreReplySchema` normalizes: the score is rounded and clamped to 0 to 100, suggestions beyond 8 are cut to 8 | Standard 16 still holds: the reply is parsed by a Zod schema. The schema now describes what we accept, not what we hope for. A request for `minimum`/`maximum` stays in the JSON schema sent to the model, as a hint. |
| `finish_reason: "length"` becomes its own failure: "The model ran out of tokens before it finished (limit 2000)" | Today a truncated reply is reported as a format error, which hides the real cause. |
| A retry tells the model why the last reply was rejected, appended to the user message | At temperature 0 an identical request fails identically; retries only help if something changes. Failed calls are still billed, so the cost counts stay as they are. |
| `provider: { require_parameters: true }` | Without it OpenRouter may route to a provider that ignores `json_schema`. If no provider supports it the error says so: "No provider for this model supports structured output. Pick another model." A model that rejects `reasoning` or `temperature` gets the same 404, so the client first resends the call without them (found in the first live runs). |
| `reasoning: { effort: REASONING_EFFORT }` with `REASONING_EFFORT = "minimal"` | Reasoning tokens cost time and count against `max_tokens`. `"minimal"` is the lowest effort that every reasoning model accepts: `"none"` is rejected by models that must reason, such as Gemini 3.5 Flash. Models that don't reason ignore it, except that Claude models start thinking with a small budget when any effort is set, so the live comparison in phase 3 shows its cost there. Decision 7. |
| `SCORER_MAX_TOKENS` 1000 to 2000 | Room for the 8 suggestions even when some tokens are spent thinking. |

The retry and timeout counts (`RETRIES = 2`, `CALL_TIMEOUT_MS = 60 s`) are in the spec and don't change.

### 2.4 Speed (item 2)

No number is promised, because nothing has been measured yet. Phase 1 measures; phase 2 changes; phase 3 compares models; every phase records the numbers in `docs/STATUS.md`. The levers, from biggest to smallest expected gain:

1. **Model choice and reasoning effort** (phases 2 and 3). The biggest factor by far, and the one the live comparison measures.
2. **No wasted retries** (phase 2): a harmless slip no longer costs 3 calls.
3. **A slimmer tailor reply** (phase 2, decision 4). `TailorReplySchema` drops `employer`, `title`, `start`, `end` of experience and the whole `education` array. The guard already forces those back to the base, so the model was writing them for nothing. Roughly a fifth to a quarter fewer output tokens, since the bullets dominate. A side effect that matters: rule 2 becomes structural, because the reply has nowhere to carry a changed employer. The trade is that the history no longer records "the tailor tried to change an employer", which nobody used. This reverses a decision in `PLAN.md` section 1.8; that is why it is a decision to confirm.
4. **Compact JSON in the prompt** (phase 2): `JSON.stringify(base)` instead of pretty-printed, fewer input tokens.

Not done, on purpose: parallel calls (the scorer needs the tailor's output), streaming (same total time), scoring the base resume first to skip a run (a different feature, and a score of an untailored resume wouldn't tell Matvey much).

### 2.5 Reading pages (items 4 and 6)

The panel's read becomes `readJobFromTab(tab, deps)` in `src/readJob.ts`:

```
1. url unreadable (no host access)      -> failure "no-access", panel shows the access notice (2.6)
2. no adapter matches (unknown site)    -> the generic adapter, if access is granted
3. sendMessage(tabId, read-job)
     reply ok                           -> job
     reply not ok                       -> failure with its code and report
     no receiver ("Receiving end does not exist")
        -> scripting.executeScript(files: [the site's script]) then sendMessage once more
           (this removes "reload the page once after installing")
        -> still nothing: failure "missing"
```

The content script (`serveJobReads`) no longer answers instantly. It tries the adapter; if the page isn't ready it watches the DOM with a `MutationObserver` for up to `READ_WAIT_MS` (4 s) and tries again on each change, then answers. Why `MutationObserver`: it is the platform's own way (standard 10), and LinkedIn draws the pane after the URL changes. A reply always carries a `ReadReport`.

Failure codes and what the panel says (errors are red text with the reason, BRAND):

| Code | Meaning | Panel text |
|---|---|---|
| `no-access` | Chrome hides this tab's URL; no permission for the site | `Resume Tailor can't see this page yet.` and the access button |
| `missing` | The content script isn't on the page and couldn't be injected | `Couldn't reach this page. Reload it, or paste the job text.` |
| `empty` | The script is there; after 4 s the job pane still had no title or description | `The job didn't finish loading. Wait a moment and read again, or paste the job text.` |
| `too-short` | A title and company were found, but the description is under `MIN_DESCRIPTION_CHARS` | `Found "<title>", but the description is too short to use.` |
| `not-a-job` | No adapter and no generic reader recognized a job | `This page doesn't look like a job posting.` |

"Read again" now shows `Tried again at 09:12:03: <the reason>` under the button each time, so a repeated failure is visibly a new attempt. Why a timestamp and not an artificial delay: it tells the truth and costs nothing.

**LinkedIn specifics** (`sites/linkedin.ts`):

- URLs: every `/jobs/*` page with a `currentJobId` query parameter, plus `/jobs/view/<id>`. The content script already matches `/jobs/*`.
- Selectors: the current ones stay first; fallbacks are added (the `#job-details` container, an element headed "About the job", the first `h1` in the pane), each recorded as a probe in the report.
- A real signed-in page can't be tested here and must not be committed. So the first version is built from the structure LinkedIn is known to use, and Matvey's debug report from his own account (probe names, counts, lengths) tells us what to adjust. Phase 4 has a manual criterion for that, and the plan expects one follow-up change from his report. That is honest, not a defect of the plan.
- Stale pane: a pane still showing the previous job after the URL changed would tailor the wrong job. The adapter compares the job id in the URL with the job id on the pane where LinkedIn puts one (the probe report shows whether it does). If they differ it counts as `empty` and the wait continues. Whether LinkedIn exposes that id on the pane is exactly what the report will show; if it doesn't, this stays a known limit in `docs/STATUS.md`.

### 2.6 Any site (item 6)

Decision 5 explains the choice. In short: one permission, asked once, and no content script runs anywhere until Matvey opens the panel.

- **Manifest:** add the `scripting` permission and `optional_host_permissions: ["https://*/*"]`. The three sites stay in `host_permissions`, so nothing changes for them. Why optional: the extension installs with no scary dialog, and Chrome asks once, when Matvey clicks "Allow on all sites". Why not `activeTab`: it is granted only for the current page until it navigates, and the panel stays open across pages, so it would lose access exactly when it matters.
- **Why the panel can't even see the URL without it:** without a host permission, Chrome hides `tab.url` from the extension. So `useActiveJobTab` returns `{ id, url: URL | null }`, and `null` means "show the access notice", not "this isn't a job".
- **The button:** `requestAllSitesAccess()` calls `browser.permissions.request({ origins: ["https://*/*"] })`. It must run inside a click handler, which a button in the panel is. It appears in the Job screen's notice and in Settings (with "Stop allowing", which calls `permissions.remove`). Only the notice has the one Action button of its screen; in Settings it is a `plain` button next to Save.
- **Not automatic:** the generic reader is `generic.content.ts` with `registration: "runtime"`: WXT builds it but adds it to no page. `readJobFromTab` injects it with `scripting.executeScript` when Matvey opens the panel on a page. Why: the spec says "Nothing runs on its own", and an always-on script on every site is a privacy and performance cost for no gain.
- **The generic adapter** (`sites/generic.ts`) reads in this order of trust, like the others: JSON-LD `JobPosting` (the existing `readJobPostingJsonLd`), then the page: title from `og:title` or the first `h1`, company from `og:site_name` or the host name, location from the JSON-LD or left empty, description from the `main` or `article` element, else the largest text block. It has the lowest trust, so a page with no title, no company or a short description is `not-a-job` and the paste form appears. `canonicalUrl` keeps the origin, the path and the query without tracking parameters (`utm_*`, `gh_src`, `ref`, `source`), and drops the fragment, because careers sites often put the job id in the query and history needs the same job to give the same key.
- `SiteSchema` gains `"generic"`. `adapterFor` keeps the three named adapters first and the generic one last, so named sites never fall to the generic reader.
- **Risks, checked in phase 5:** (a) WXT's runtime registration and its output file name; the fallback is a `scripting.executeScript` with the built file path. (b) Playwright can't click Chrome's permission dialog, so the grant itself is a manual check; automated tests cover everything around it (see section 4).

### 2.7 Models (item 7)

- `listModels()` in `src/llm/openrouter.ts`: `GET /models`, no key needed, parsed with Zod (`id`, `name`, `pricing.prompt`, `pricing.completion`, `supported_parameters`). Only models that support `structured_outputs` are offered, since both calls depend on it. Same base URL, same file, one function per operation (standard 7).
- Settings: the two model fields become a text input with a `<datalist>` of `id, price` options such as `anthropic/claude-haiku-5.5, $0.10 in / $0.50 out per 1M tokens`. Typing any id still works. If `/models` can't be reached the field is a plain input, as today. Saving an id that isn't in a loaded list shows a warning, not a refusal, because OpenRouter adds models often.
- "Use recommended models" sets both fields to the defaults. Why: saved settings keep the old defaults, so changing `config.ts` alone would change nothing for Matvey.
- **Which models are the defaults** is decided by data, not by this plan. Phase 3 runs the live script on one fixture with three pairs (it is the limit of 3 live runs per phase), prints seconds, rounds, score and cost, and Matvey picks. Candidates, from OpenRouter's catalog on the planning date, not yet tried on his resumes: tailor `anthropic/claude-haiku-5.5` ($0.10 in, $0.50 out per 1M tokens) and `anthropic/claude-sonnet-5.5` ($2.00, $10.00); scorer `openai/gpt-5.6-luna` ($0.20, $1.20); baseline the current `openai/gpt-4.1-mini` and `google/gemini-2.5-flash`. Keeping the two from different vendors makes the scorer a more independent judge. Rule 8 only requires different models.

### 2.8 Resume import (item 1)

Flow: Resumes, then "Import resume", then a file (PDF, DOCX or `.txt`) or pasted text, then "Read resume", then the normal `ResumeForm` opened with the draft and a notice, then Matvey edits and presses Save, which is the existing `saveResume`. Nothing is stored before Save (rule 9).

- `resumeSource.ts` turns the input into text in the panel: PDF with `unpdf` (already used in the tests; moved from `devDependencies` to `dependencies`), DOCX with `mammoth` (new dependency; it handles lists and tables that a hand-written reader would miss, standard 10), `.txt` and pasted text as they are. No text found (a scanned PDF) returns "This file has no text. Paste the text instead." More than `IMPORT_MAX_CHARS` is refused, not cut, so nothing is silently lost.
- `importResume.ts` makes one call through `chatJson` with the tailor model, temperature 0, `ResumeImportSchema`: contact, headline, city, summary, experience (employer, title, start, end, bullets as strings), skills, education, and `leftOut: string[]` (text the model couldn't place, such as Projects or Languages, copied as written). Code then assigns every id and builds a `Resume`. Why `leftOut`: the resume model has no Projects, Certifications or Languages sections (known limit in `STATUS.md`); the list shows what the form can't hold, so nothing disappears silently, and Matvey can paste it into the summary or an experience entry.
- **Honesty check, in code** (rule 9): every number in the draft must appear in the source text, using the same `numbersIn` that `honesty.ts` uses. It is exported from a small shared module so neither file borrows the other's private helper (standard 8). Numbers that fail are listed above the form: `Not found in your file: 40%`. They are warnings, not reversions, because Matvey is checking the draft anyway and the number may be a formatting difference.
- Runs in the panel, not the background. Why: it is one call, Matvey is watching it, and closing the panel just cancels it. There is no run state to recover. The key is read through `storage.ts` and sent only through `chatJson`.
- Cost is shown after the call (`Read in 6 s · $0.004`). The debug log records it as `purpose: "import"`.
- **Risk, checked first in phase 6:** `unpdf` must work under the extension's CSP in the panel. The tests already build PDFs and DOCX with the project's own `buildPdf` and `buildDocx`, so the end-to-end test imports a real generated file. If `unpdf` can't run under MV3 CSP, PDF import falls back to "paste the text" and the plan says so in `STATUS.md`.

### 2.9 States

New states for the panel only (they are not runs, so they aren't in `runState.ts`).

| State | Meaning | Label on screen | Color |
|---|---|---|---|
| Reading job | The panel is asking the page, possibly waiting up to 4 s | `Reading job` | Action blue |
| Needs access | No host permission for this site | `Resume Tailor can't see this page yet.` | Ink, with the Action button |
| Can't read | A read failed with a code from 2.5 | the text for that code | Low red, text |
| Reading resume | The import call is in flight | `Reading resume` | Action blue |
| Check and save | The draft is in the form | `Imported. Check every field, then save.` | Close amber |
| Import failed | File unreadable or the call failed | the reason | Low red, text |

### 2.10 Messages

The two runtime messages stay. `ReadJobReply` changes:

| From to | Message | Reply |
|---|---|---|
| Side panel to content script | `{ type: "read-job" }` | `{ ok: true, job, report } \| { ok: false, code, reason, report }` |
| Side panel to background | `{ type: "start-run", job, resumeId }` | unchanged |

The `report` is always present so the Debug tab can show a successful read too. The panel adds `script: "injected" | "missing" | "no-access"` itself, since the content script can't report its own absence.

### 2.11 Tooling and checks

- New packages: `mammoth`, and `unpdf` moved to `dependencies`. No other tooling. All commands through npm scripts (standard 5).
- `eslint.config.js`: `importResume.ts` joins `engineFiles`. No rule is turned off.
- Coverage stays at 80% of `src/**`; every new module in `src/` has a unit test file.
- Live runs: at most 3 per phase, each capped at $0.10 by the loop. Matvey runs them with his key; phases 1, 2 and 3 use them.

## 3. Phases

### Phase 1: Debug mode and timing (item 5; the tool for 2, 3 and 4)

Builds: `Settings.debug`, `CallTrace` and `ReadReport` types, `opts.onCall` in `chatJson`, the `debugLog` storage record, the Debug tab, `debug.ts`, timing in `live.ts`.

- [x] `SettingsSchema` parses stored settings without `debug` as `debug: false`; a model test covers it.
- [x] `chatJson` calls `onCall` once per attempt. Unit tests with the stub cover each outcome: `ok`, `http-error` (401, 402, 500), `timeout`, `network`, `bad-json`, `bad-format`, `truncated` (stub reply with `finish_reason: "length"`). Each trace has `ms`, `status`, tokens (null when the response has none) and `costUsd`.
- [x] A unit test serializes every trace from the cases above and asserts the API key string and a string from the request (a resume bullet) appear in none of them.
- [x] `reply` is cut to `DEBUG_REPLY_CHARS`.
- [x] Storage: `appendDebugEntry` puts the newest first and keeps 50 (unit test appends 60); `clearDebugLog` empties it; `watchDebugLog` fires.
- [x] With the switch off the background writes nothing (runner test with a fake); with it on, a run writes one trace per attempt.
- [x] Debug tab: hidden when off, shown when on (e2e). Lists the calls of a stubbed run with model, ms, tokens, cost and outcome. "Clear log" empties it. "Copy report" shows `Copied`; the text builder `debug.ts` is unit-tested and its output contains no key.
- [x] The Job screen shows seconds per round only with debug on (e2e both ways).
- [x] `npm run live` prints for every call: purpose, model, attempt, seconds, tokens in and out (and reasoning), cost. Check by running it against a stub in a unit test of the formatter, and once for real (see next item).
- [ ] Matvey runs `npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json` once with the current defaults. The numbers go into `docs/STATUS.md` under "Speed baseline" with the date. This is the "before".
- [x] `npm run check` passes

### Phase 2: Replies that parse, and faster calls (items 3 and 2)

Builds on phase 1 (the trace shows whether each fix worked). Builds: 2.3 and 2.4.

- [x] Score normalization: `78.5` becomes 79 (round half up), `104` becomes 100, `-3` becomes 0, 9 suggestions become the first 8. Unit tests for each.
- [x] JSON extraction: a reply in a ```` ```json ```` fence, a reply with a sentence before and after, and plain JSON all parse. A reply with no object is `bad-json`. Unit tests.
- [x] `finish_reason: "length"` gives `The model ran out of tokens before it finished (limit 2000)`, a different message from a format error. Unit test.
- [x] After a rejected reply the next attempt's user message ends with the reason; the first attempt's doesn't. Unit test reads both stub calls with `messagesOf`. The cost of the failed attempts is still counted (the existing cost tests pass).
- [x] The request body has `provider.require_parameters: true` and `reasoning.effort` equal to `REASONING_EFFORT`. A 404 "No endpoints found" becomes the clear message. Unit tests.
- [x] `SCORER_MAX_TOKENS` is 2000 and lives in `config.ts` only.
- [x] Slim tailor reply: `TailorReplySchema` has no employer, title, dates or education. Honesty tests are rewritten so each rule is still proven: a reply carrying extra employer, title, date or education fields (Zod strips them) leaves the base values; bullets, headline, summary, skills and city keep their tests unchanged.
- [x] Prompt input uses compact JSON. `tailor.test.ts` checks the user message contains no indentation.
- [x] e2e: a run where the stub's scorer returns a fenced reply with 9 suggestions ends `Target reached` or `Best of 5 rounds`, not `Failed`.
- [ ] Matvey runs the live script on the same fixture, at most 2 more times. Before and after numbers (seconds per call, tokens, rounds, score, cost) go into `docs/STATUS.md`. No number is required to improve by a set amount; the record is the criterion. If a format failure still shows up, the Debug tab's raw reply is what we read next.
- [x] `npm run check` passes

### Phase 3: Choosing models (item 7)

Builds on phase 2 (reasoning and structured-output requests must already be right for a model comparison to be fair).

- [x] `listModels()` parses a recorded `/models` fixture (`tests/fixtures/openrouter-models.json`, trimmed, no secrets) and keeps only models whose `supported_parameters` include `structured_outputs`. A price formatter returns `$0.10 in / $0.50 out per 1M tokens`. Unit tests.
- [x] Settings model fields offer the list as a `<datalist>`. e2e with the `/models` route stubbed: the options appear with prices.
- [x] e2e with the `/models` route failing: the fields still accept typed ids and Save works.
- [x] Saving an id that isn't in a loaded list shows a warning and saves. Saving equal models is still refused (existing test).
- [x] "Use recommended models" sets both fields to the `config.ts` defaults (e2e). The defaults still differ from each other (a unit test over the config).
- [ ] Live comparison, at most 3 runs on one fixture: the current defaults, Haiku 5.5 with Luna, Sonnet 5.5 with Luna. A table with seconds, rounds, final score, cost and any failure goes into `docs/STATUS.md`. Matvey chooses; the defaults in `config.ts` change to his choice (or stay), and the change is noted in `docs/TECH_STACK.md`.
- [x] `npm run check` passes

### Phase 4: Reading pages reliably, LinkedIn first (item 4)

Builds on phase 1 (the report). Builds: 2.5.

- [x] `readJobFromTab` unit tests with injected browser functions: reply ok returns the job; no receiver then inject then retry succeeds (`script: "injected"`); no receiver and injection fails gives `missing`; each failure code from the table maps to its panel text.
- [x] `serveJobReads` waits: an adapter that finds nothing at first and succeeds after a DOM change within 4 s returns the job; one that never succeeds answers `empty` after `READ_WAIT_MS` (unit tests with fake timers and happy-dom).
- [x] LinkedIn URLs: `/jobs/search-results/?currentJobId=1`, `/jobs/search/?currentJobId=1`, `/jobs/collections/recommended/?currentJobId=1` and `/jobs/view/title-1/` all match and give the canonical `https://www.linkedin.com/jobs/view/1/`. Unit tests.
- [x] A new hand-made fictional fixture for the newer LinkedIn layout (`linkedin-job-search-results.html`) reads through the fallback selectors; the old fixtures still pass; a fixture with a title and company but a short description gives `too-short`. The report lists each probe with its count and length.
- [x] A fixture where the pane shows a different job id than the URL is `empty`, not a wrong job (only if the id exists on the pane; see 2.5).
- [x] "Read again" shows `Tried again at <time>: <reason>` after each failed attempt, with a new time each click (e2e clicks twice).
- [x] e2e: the existing read-job cases still pass; the unreadable-page case now shows the `not-a-job` or `empty` text, not the old generic sentence.
- [x] Each read, successful or not, appears in the Debug tab with its probes (e2e).
- [ ] Manual, by Matvey on his real signed-in LinkedIn with debug on: open a job from search results, click another job, and read both. If either fails, "Copy report" and send it; the follow-up fix to the selectors is made from that report and is not a failure of this phase. The outcome is noted in `docs/STATUS.md`.
- [x] `npm run check` passes

### Phase 5: Any site (item 6)

Builds on phase 4 (the inject-and-retry path is reused; the report covers the generic adapter).

- [x] The manifest has `scripting` and `optional_host_permissions: ["https://*/*"]`; the three sites are still in `host_permissions` (a test reads the built manifest).
- [x] `access.ts` unit tests with a fake `browser.permissions`: `hasAllSitesAccess` reflects `contains`; `requestAllSitesAccess` calls `request` with the origin pattern; `revoke` calls `remove`.
- [x] `sites/generic.ts` unit tests on fictional fixture pages: one with JSON-LD, one with only `og:title`, an `h1` and a `main` element, one that is a plain article (gives `not-a-job`), one with a short description (gives `too-short`). `canonicalUrl` drops `utm_source`, `gh_src` and the fragment and keeps `?job=123`; two tracking variants of one URL give the same key.
- [x] `adapterFor` still returns the LinkedIn, Greenhouse and Lever adapters for their URLs, never the generic one (unit test); the generic one is last and matches https pages only.
- [x] `useActiveJobTab` returns `url: null` for a tab whose URL is hidden; the Job screen then shows `Resume Tailor can't see this page yet.` with the one Action button. e2e.
- [x] Settings shows "Read job pages on any site", its state and a `plain` "Allow on all sites" or "Stop allowing" button (e2e checks the state text with the permission call stubbed at the `access.ts` seam).
- [x] The generic script is built but registered on no page: the built manifest has no `content_scripts` entry for it (test over the manifest).
- [x] e2e: a generic fixture page is read through injection. Playwright can't click Chrome's permission dialog, so the page is served at `https://openrouter.ai/careers/...`, a host the extension can already see, which runs the same inject-and-read path without the optional permission. The grant itself is the manual check below.
- [ ] Manual, by Matvey: in Chrome, click "Allow on all sites" and accept the dialog once; open two real careers pages that aren't on the three sites; read each, tailor one. Then "Stop allowing" and check the notice returns. Notes go into `docs/STATUS.md`.
- [x] `npm run check` passes

### Phase 6: Resume import (item 1)

Independent of 4 and 5; it needs phase 1 only for the trace. It can swap places with them (decision 2).

- [x] `resumeSource.ts` unit tests: a PDF made by `buildPdf` from the fixture resume yields text that contains the fictional name and an employer; a DOCX made by `buildDocx` the same; a `.txt` file and pasted text pass through; a PDF with no text gives `This file has no text. Paste the text instead.`; text over `IMPORT_MAX_CHARS` is refused with its size in the message.
- [x] `importResume.ts` unit tests with the stub: a good reply becomes a `Resume` that passes `ResumeSchema` with unique ids; `leftOut` is returned; a draft number not in the source is listed in `warnings`; a reply that fails the schema retries (the existing `chatJson` behavior) and then returns the error; the cost is returned.
- [x] The number check shares `numbersIn` with `honesty.ts` through a small shared module, and `honesty.ts` tests still pass. No file imports another file's private helper.
- [x] `importResume.ts` is in `engineFiles` and `npm run lint` passes (it never imports `wxt/*` or `storage`).
- [x] e2e: in Resumes, "Import resume" with a generated PDF and the stub returning a resume opens the form filled in, with the notice `Imported. Check every field, then save.`, the `leftOut` list and any warnings; nothing is in storage until Save; after Save the resume is in the list. The same for pasted text. With no API key the panel says `Add your OpenRouter API key in Settings`.
- [x] e2e: a failing import call shows the reason and leaves storage untouched.
- [x] `unpdf` runs in the built extension's panel under MV3's CSP (the PDF e2e case proves it). If it can't, PDF import is reduced to "paste the text", and that is written in `docs/STATUS.md` as a limit.
- [ ] Manual, by Matvey with his key: import one real PDF and one real DOCX of his own resumes, compare with the originals, and note what was dropped or misread. Real resumes never go into the repo.
- [x] `npm run check` passes

### Last step

- [x] The whole branch is reviewed against `build/tailor` by a fresh subagent against `docs/CODE_STANDARDS.md` and the updated `docs/SPEC.md`; everything it would block is fixed; findings and changes are reported.
- [x] `docs/STATUS.md` has the speed numbers, the model comparison, the new known limits and the manual checks still waiting; `README.md` mentions the debug switch and the one-time "Allow on all sites".
- [x] `npm run check` passes

## 4. End-to-end tests

New or extended files in `tests/e2e/`:

| File | What it proves |
|---|---|
| `debug.spec.ts` (new) | The switch shows and hides the Debug tab; a stubbed run fills the call table; clear works; the log holds no key |
| `settings.spec.ts` (extended) | Model suggestions with prices, the failing `/models` fallback, "Use recommended models", the debug switch persists, the access control states |
| `read-job.spec.ts` (extended) | Each failure text, "Read again" with a new time, the newer LinkedIn fixture, a short description, the access notice, a generic page |
| `run.spec.ts` (extended) | A fenced, over-long scorer reply still completes the run |
| `resumes.spec.ts` (extended) | Import from a generated PDF and from pasted text, the draft notice, the left-out list, no storage before Save, the failure path, the missing key |

Helpers: `tests/helpers/llmStub.ts` gains a step with `finishReason` and `usage` tokens, and a route for `/models`; `tests/helpers/pages.ts` serves the new fixtures; `tests/fixtures/` gets fictional pages (the newer LinkedIn layout, three generic careers pages) and a trimmed `openrouter-models.json`. No fixture holds real data.

## 5. How each request is checked

| Request | Checked by |
|---|---|
| 1. Import | Phase 6: `resumeSource` and `importResume` unit tests, the import e2e cases, Matvey's manual import of two real files |
| 2. Speed | Phases 1 to 3: the live numbers before and after in `STATUS.md`; the unit tests on the request and the slimmer reply; the Debug tab's timings |
| 3. Format error | Phase 2: unit tests on normalization, extraction, truncation, retry feedback and the request; the e2e run with a fenced reply; the raw-reply trace if it recurs |
| 4. LinkedIn | Phase 4: unit and e2e tests on URLs, waiting, codes, "Read again"; Matvey's manual check with his own report |
| 5. Debug mode | Phase 1: the trace tests (including no key), the storage tests, `debug.spec.ts` |
| 6. Any site | Phase 5: the generic adapter tests, the manifest tests, the access tests, the e2e notice; Matvey's manual grant and two real pages |
| 7. Models | Phase 3: the `listModels` tests, the Settings e2e cases, the live comparison table |

## 6. Standards check

- Standard 7 (one way per thing): the new OpenRouter operation `listModels` lives in `src/llm/openrouter.ts`; the debug log goes through `src/storage.ts` with one function per operation; every fixed number is in `src/config.ts` (standard 9).
- Standard 8 (modules don't borrow private helpers): `numbersIn` moves to a small shared module, not imported out of `honesty.ts`.
- Standard 12 (bring code up to standard when extending): `JobScreen.tsx` is about 10 KB and gets the read-state changes. If it passes one clear job (reading, running, result), the read state is split out into its own component in the same change. `SiteReady` and `useJobRead` are the candidates.
- Standard 14 (code enforces the rules): rule 2 becomes structural in the slimmer reply; the no-key log is a test; the import review is code that refuses to save before Save; the "different models" check stays.
- Standard 16 (Zod on every reply): the lenient schemas are still Zod schemas.

## 7. Risks

- **LinkedIn selectors can only be confirmed on Matvey's account.** The plan handles it with a report and one expected follow-up change, not by guessing.
- **WXT runtime registration and the optional-permission dialog** behave in ways only a real Chrome shows. Phase 5 has a fallback and a manual check for each.
- **`unpdf` under MV3 CSP.** The first thing phase 6 proves.
- **Model recommendations are untested on real resumes.** That is why phase 3 compares before changing defaults.
- **`require_parameters` can make a model unavailable** if none of its providers support structured output. The message says so, and the model list is already filtered.

## 8. Not in this plan

A subscription instead of the API (not possible, see `docs/IMPROVEMENTS.md`), scoring the base resume first, LLM-assisted reading of unknown sites (decision 9), any autofill (build 2), Projects, Certifications and Languages sections in the resume model, browsers other than Chrome.

## 9. Decisions

Each is built as proposed unless Matvey says otherwise.

1. **Branch.** `build/improvements`, cut from `build/tailor`, so build 1 stays clean for merging. Alternative: keep working on `build/tailor`.
2. **Phase order.** Debug, replies and speed, models, LinkedIn, any site, import. The first three fix what hurts today and give the numbers; import (your first item) is independent and can go first if you prefer. Say so and phases swap.
3. **The `docs/SPEC.md` edits** in `docs/IMPROVEMENTS.md`, including the two new rules 9 and 10.
4. **A slimmer tailor reply**, which reverses the "full resume" choice in `PLAN.md` section 1.8. Gain is real but modest (about a fifth to a quarter of output tokens); the cost is that the history stops recording attempted employer changes. If you would rather keep the old shape, only the 2.4 lever 3 and its tests go.
5. **One all-sites permission** (`https://*/*`, optional, asked once) over per-site grants. Per-site would show a nicer dialog but needs a click for every new company, and Chrome hides the URL until the permission exists, so the panel couldn't even say which site to ask for.
6. **Import:** one LLM call on the tailor model, run in the panel, `unpdf` for PDF and `mammoth` for DOCX (one new dependency), a review step before saving, and number warnings instead of reversions.
7. **Reasoning effort `minimal`** on both calls (the plan first said `low`; `minimal` is the lowest every reasoning model accepts, see 2.3). It is the one speed lever that may lower quality, so phase 2 and 3's live runs show its effect before it stays.
8. **Defaults for models** are chosen after the phase 3 comparison, by you.
9. **No LLM-assisted reading of unknown pages.** An unknown site that the generic reader can't parse gets the paste form, as today. Adding a model call to extract the job is possible later, with a cost per read.
10. **The debug log keeps the raw reply of failed calls** (first 3000 characters, 50 entries), in `chrome.storage.local` only. A good reply is the rewritten resume, so it isn't kept. (Changed during phase 1 after review; the first version of this plan kept every reply.) "Clear log" removes them; turning the switch off stops recording but doesn't delete.
