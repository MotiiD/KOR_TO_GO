# Status

Build 1 (Tailor) is built on the branch `build/tailor`, all 6 phases.

Build 3 (Improvements, `docs/PLAN_IMPROVEMENTS.md`) is built on the branch `build/improvements`, all 6 phases.

Build 4 (Sections, `docs/PLAN_SECTIONS.md`) is built on the branch `build/sections`, all 4 phases. What is left is Matvey's own checks with a real key and real pages (see "For Matvey to check").

## Running it

```powershell
npm install
npm run e2e:install
npm run dev     # Chrome with the extension; click the toolbar icon for the side panel
npm run build   # .output/chrome-mv3, load it unpacked
npm run check   # lint, format, typecheck, unit tests with coverage, e2e
npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json   # real models, needs OPENROUTER_API_KEY in .env
```

On a network that inspects TLS, set `$env:NODE_OPTIONS="--use-system-ca"` before `npm run e2e:install`.

## Built

- **Project:** WXT, React 18, TypeScript strict, ESLint (no `any`, no `as`, no `storage.sync`, no `console`, no cycles, the engine never imports `wxt/*` or storage), Prettier, Vitest (80% line coverage on `src/**`), Playwright with the built extension, Husky.
- **Data:** `src/model.ts` (Zod schemas), `src/storage.ts` (the only `chrome.storage` access, local only), `src/config.ts` (every fixed number).
- **Resumes, profile, settings:** forms in the side panel. A resume has contact details, headline, city, summary, experience, projects (name, link, bullets), skills, education, certifications (name, issuer, date) and languages (name, level). The same model for tailor and scorer is refused. Settings also has the debug switch, the model suggestions and the all-sites switch.
- **Reading jobs:** adapters for LinkedIn, Greenhouse, Lever and any other https page in `src/sites/`, content scripts that answer `read-job`, a paste fallback, and a local pick of the closest base resume (`src/pick.ts`). `src/readJob.ts` asks the tab and injects the site's script when none is there.
- **Engine:** `src/llm/openrouter.ts` (60 s timeout, 2 retries with the rejection reason, cost from usage data, the model list), `tailor.ts`, `scorer.ts`, `honesty.ts` (rules 2 to 6), `city.ts`, `loop.ts` (target 80, 5 rounds, $0.10 cap with a forecast), `changes.ts`, `importResume.ts`.
- **Running from the panel:** `src/runner.ts` in the background worker (keep-alive, recovery of an interrupted run), live progress, the result view with side-by-side highlights, flags to approve or remove, gaps, reverts and cost.
- **Resume file and history:** DOCX (default, `src/docx.ts`) or PDF (`src/pdf.ts`: A4, Helvetica, selectable text), chosen in Settings and switchable beside the Download button, named like `Matvey_D_Backend_Developer.docx` (`src/fileName.ts`). Download only when no flag is pending (`src/approval.ts`). A History tab with status, and Tailor again replacing the record.
- **After the first live runs:** the guard drops an added skill that sits in a different family from the skill it names (`src/skills.ts`; unknown skills still go to approval); the scorer returns `missing`, the requirements rewording can't fix, shown as "Not in your resume"; the client remembers per model which parameter variant OpenRouter accepted; History has search, a status filter (from two rows up) and a summary of jobs, average score and cost (`src/historyView.ts`); `npm run live:all` runs every job fixture under `LIVE_ALL_CAP_USD`.
- **Panel look:** the refreshed design in `docs/BRAND.md`: gradient header with logo mark, icon tabs, soft-shadow cards, a score ring and top band on the result, a bar per round while running, pill badges, focus rings, light and dark themes.

## Resume design

The files use one minimal template, modeled on a one-page resume Matvey supplied: A4, narrow margins, small type, a centered name, headline and contact line, centered CAPS section headings with a thin rule, bullets, and entry lines with a bold title ("Title - Employer | dates"). Sections run Summary, Skills, Experience, Education. DOCX uses Calibri and PDF uses Helvetica. The layout is the same for every resume and is not stored per resume.

## Improvements: progress

- **Phase 1, debug mode and timing.** Settings has a "Debug mode" switch (off by default). While it is on, every model call (time, tokens, reasoning tokens, cost, outcome, and the first 3000 characters of the reply when the call failed) and every page read is kept in `debugLog` (50 entries, newest first, written in order), shown in a Debug tab with "Copy report" and "Clear log". The log never holds the key or the request. The Job screen shows seconds per round while debug is on, and `npm run live` prints one line per call.
- **Phase 2, replies that parse and faster calls.** The scorer accepts a score off the scale (rounded and clamped to 0 to 100) and extra suggestions (cut to 8). The client finds JSON inside a code fence or a sentence, reports a cut-off reply as `The model ran out of tokens before it finished (limit 2000)`, tells the model on a retry why its last reply was rejected, asks only for providers that support the schema (`provider.require_parameters`) and sends `reasoning.effort = minimal`. The tailor reply no longer carries employers, titles, dates or education, so rule 2 holds by construction. `SCORER_MAX_TOKENS` is 2000. The live before/after numbers are still to come (see "Speed baseline").
- **Phase 3, choosing models.** Settings offers the models that support structured output (from OpenRouter's public list) with their prices in the two model fields, warns when a typed id isn't in the list, falls back to plain inputs when the list can't be loaded (and tries again on the next visit), and has a `Use recommended models` button. A saved model that is no longer in that list is flagged as soon as Settings opens. The old default scorer `google/gemini-2.5-flash` is no longer on OpenRouter, so the default scorer is now `google/gemini-3.1-flash-lite` (fast flash-lite tier, structured output, $0.25 in / $1.50 out per 1M tokens) and the tailor was `openai/gpt-4.1-mini` (no reasoning step, structured output, $0.40 / $1.60). They were chosen for tier and catalog support, not measured; the first live runs changed the tailor (see "First live runs"): OpenRouter publishes no speed figures without a key, so the comparison in "Model comparison" is still the way to pick by real speed.
- **Phase 4, reliable page reads.** The content script waits up to 4 s (`READ_WAIT_MS`) for a single-page app to draw the job before it answers. A read that fails now says why: `empty` (the pane never filled), `too-short` (a card with a stub description), `not-a-job`, or `missing` (no script answered even after the panel injected one). A tab opened before the install no longer needs a reload. `Read again` shows `Tried again at 09:12:03: <reason>`. LinkedIn matches every `/jobs/*` URL with a `currentJobId` (including `/jobs/search-results/`), has fallback selectors for the newer layout and an `About the job` heading fallback, and refuses a pane whose `data-job-id` is another job. With debug on, every read is in the Debug tab with its probes (counts and lengths, never page text). The job screen was split into `ReadyJob`, `SiteReady` and `useJobRead`. If LinkedIn still can't be read, turn on Debug mode, read the page, press `Copy report` in the Debug tab and send it: the selectors are adjusted from that report.
- **Phase 5, any site.** The manifest has the `scripting` permission and `https://*/*` as an optional host permission; the three sites stay required. A generic adapter (`src/sites/generic.ts`) reads any other https page: JSON-LD first, then the `h1`, `og:site_name` and the `main`/`article` element, and counts a page as a job only when it has structured data or at least three job-specific phrases. Its script is built but registered on no page: the panel injects it when it opens on a page. When Chrome hides a tab's address (no access yet), the Job screen shows `Resume Tailor can't see this page yet.` with `Allow on all sites`, and Settings has the same switch with `Stop allowing`. Playwright can't click Chrome's permission dialog, so the grant itself is a manual check. The inject-and-read path is tested on a host the extension already sees, the not-allowed state against the real permission, and the allowed state and `Stop allowing` with the permission calls replaced in the panel page.
- **Phase 6, resume import.** Resumes has `Import resume`: a PDF (`unpdf`), a DOCX (`mammoth`), a `.txt` file or pasted text becomes text in the panel. One call on the tailor model (`src/importResume.ts`, purpose `import` in the debug log) reads it into the resume structure, and the draft opens in the normal form with `Imported. Check every field, then save.`, the cost, any numbers that are not in the file, and a `Left out` list for what the resume model has no place for (interests, publications). Nothing is saved before Save. Pasted text wins over a chosen file. The import works in the built extension under Chrome's extension CSP: the PDF and DOCX end-to-end cases build a real file with the project's own builders and import it. Files over 30000 characters are refused, not cut; a PDF with no text says so.

## Sections progress

- **Phase 1, the record and the file.** `ResumeSchema` has `projects`, `certifications` and `languages`, each defaulting to `[]`, so resumes and history records saved before still load. `resumeToLines` writes them after Experience (Projects) and after Education (Certifications, Languages); the PDF, the DOCX and the scorer's text all come from it. Project bullets count for the closest-resume pick.
- **Phase 2, the form.** `BulletsEditor`, `EntryActions` and `src/lists.ts` were extracted from `ResumeForm`, and the form has Projects, Certifications and Languages blocks with add, remove and (for the three sections) move. Errors are dropped when an entry moves or goes, because they are kept by position.
- **Phase 3, tailor, guard and result.** The tailor reply has `projects` (bullets only). `guardBulletEntries` is one implementation for experience and projects. Project names, links, certifications and languages come only from the base, and numbers in them (but not in a link) are allowed in bullets. `listChanges` and the result's side-by-side view cover projects.
- **Phase 4, the import.** The import reads projects, certifications and languages into their own sections; `Left out` keeps only what has no place (interests, publications). The number check reads the new sections too.

## Known limits

- The resume model has no skill categories (grouped skills) and no other sections (interests, publications, volunteering, awards); an import lists them under `Left out`. Projects have no dates.
- The tailor may reword and reorder a project's bullets, and nothing else: it does not add, drop or reorder projects, certifications or languages.
- A resume with all three sections may need a second page.
- An imported certification with no issuer, or a project with no bullet, opens in the form with that field empty. Saving needs it filled, so you decide what goes there.
- LinkedIn's signed-in selectors are unverified against a real account. A pane that still shows the previous job is only caught when LinkedIn puts a `data-job-id` on it; the debug report shows whether it does.
- The generic reader takes the first JobPosting in a page's JSON-LD, so a careers index page that lists several jobs reads the first one.
- Chrome's own pages (the new tab page, `chrome://`) can't be read by any extension, and Chrome hides their address, so they look like a site that needs access.
- Numbers written as words ("doubled", "five") are not caught by the guard (plan decision 9) or by the import check.
- The debug log can lose an entry when the background and the panel write at the same moment.
- The real loop has run against OpenRouter only through `npm run live` on the three job fixtures (see "First live runs"). A run from the side panel, the retry paths against a real failure and the other model pairs are still unmeasured.

## Decisions waiting for a yes

Decisions 1 to 4 in `docs/PLAN.md` section 10 were settled. Decisions 5 to 10 were built as proposed and still need Matvey's yes: Tailor again replaces the record, a failed run with no scored version is not saved, the base resume is picked locally, coverage counts `src/**` only, numbers written as words are not caught, and contact details live on each resume.

`docs/PLAN_IMPROVEMENTS.md` section 9 was built as proposed, with two changes made while building: reasoning effort is `minimal` and not `low` (decision 7), and the debug log keeps the raw reply of failed calls only (decision 10).

## For Matvey to check

- `npm run live` with a real key: the "before" numbers (Speed baseline) and the three model pairs (Model comparison), at most 3 runs per phase.
- LinkedIn while signed in, with Debug mode on: open a job from search results, click another job, read both. If either fails, press `Copy report` and send it.
- In Chrome: click `Allow on all sites` and accept the dialog once, open two real careers pages that aren't on the three sites, read each and tailor one. Then `Stop allowing` and check the notice returns.
- Import one real PDF and one real DOCX of your own resumes, ones that have projects, certifications and languages, and compare with the originals. Note what was misplaced. Real resumes never go into the repo.
- A real run from the side panel, closing and reopening the panel mid-run.
- A real DOCX opened in Word and a real PDF in Chrome's viewer.

## Speed baseline

Waiting for Matvey: run `npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json` once with the current defaults (needs `OPENROUTER_API_KEY` in `.env`) and paste the per-call lines here with the date. This is the "before" for phases 2 and 3; the first pair of the comparison below is the same run.

## First live runs

7 Dec 2026, `npm run live` with a real key, scorer `google/gemini-3.1-flash-lite`, all three fixtures, about $0.03 in total.

- The default tailor `openai/gpt-4.1-mini` failed every call: with `require_parameters` OpenRouter found no endpoint because the request carried `reasoning`, which that model rejects. `anthropic/claude-haiku-5.5` failed the same way because of `temperature`. Both showed the message "No provider for this model supports structured output", which was wrong.
- The client now sends the call again without `reasoning`, then without `temperature`, then without both, inside one attempt (a 404 is not billed). The default tailor is now `google/gemini-3.5-flash-lite`, which accepts the full request.
- Backend Developer fixture, one run each: `google/gemini-3.5-flash-lite` 2.0 s for the tailor call, 92/100 in 1 round, $0.002; `openai/gpt-4.1-mini` 5.0 s, 92/100 in 1 round, $0.001; `anthropic/claude-haiku-5.5` 6.5 s (700 reasoning tokens), 88/100 in 1 round, $0.001.
- Frontend and Data Engineer fixtures with the new default: 85/100 in 2 rounds, $0.005 and $0.004.
- With the family check, 8 Dec 2026, `npm run live:all` (default models, $0.024 in total): Backend 85/100 in 1 round, Data Engineer 75/100 in 5 rounds, Frontend 65/100 in 5 rounds. Earlier runs reached 85 on the last two only because HTML, CSS and Airflow were added as "close to" TypeScript or Docker. The honest score is lower, and `Missing` says why (a backend title, no design-system work, no Airflow).
- To run on this network, Node needs `NODE_USE_SYSTEM_CA=1` (a proxy re-signs the TLS certificate).

## Model comparison

Waiting for Matvey, at most 3 live runs on one fixture (each is capped at $0.10 by the loop). In PowerShell:

```powershell
$env:TAILOR_MODEL = "openai/gpt-4.1-mini";         $env:SCORER_MODEL = "google/gemini-3.1-flash-lite"; npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json
$env:TAILOR_MODEL = "anthropic/claude-haiku-5.5";  $env:SCORER_MODEL = "openai/gpt-5.6-luna";     npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json
$env:TAILOR_MODEL = "anthropic/claude-sonnet-5.5"; $env:SCORER_MODEL = "openai/gpt-5.6-luna";     npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json
```

Paste the per-call lines and the final score and cost for each pair into this section, then say which pair to make the default.
