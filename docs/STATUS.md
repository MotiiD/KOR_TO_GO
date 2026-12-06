# Status

Build 1 (Tailor) is built on the branch `build/tailor`, all 6 phases. What is left is Matvey's own checks with a real key and real pages (see the end of this file).

Build 3 (Improvements, `docs/PLAN_IMPROVEMENTS.md`) is in progress on `build/improvements`. Phase 1 (debug mode and timing) is built. The sections "Improvements: progress" and "Speed baseline" at the end of this file are kept up to date as it goes.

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
- **Resumes, profile, settings:** forms in the side panel. The same model for tailor and scorer is refused.
- **Reading jobs:** adapters for LinkedIn, Greenhouse and Lever in `src/sites/`, content scripts that answer `read-job`, a paste fallback, and a local pick of the closest base resume (`src/pick.ts`).
- **Engine:** `src/llm/openrouter.ts` (60 s timeout, 2 retries, cost from usage data), `tailor.ts`, `scorer.ts`, `honesty.ts` (rules 2 to 6), `city.ts`, `loop.ts` (target 80, 5 rounds, $0.10 cap with a forecast), `changes.ts`.
- **Running from the panel:** `src/runner.ts` in the background worker (keep-alive, recovery of an interrupted run), live progress, the result view with side-by-side highlights, flags to approve or remove, gaps, reverts and cost.
- **Resume file and history:** DOCX (default, `src/docx.ts`) or PDF (`src/pdf.ts`: A4, Helvetica, selectable text), chosen in Settings and switchable beside the Download button, named like `Matvey_D_Backend_Developer.docx` (`src/fileName.ts`). Download only when no flag is pending (`src/approval.ts`). A History tab with status, and Tailor again replacing the record.

## Resume design

The files use one minimal template, modeled on a one-page resume Matvey supplied: A4, narrow margins, small type, a centered name, headline and contact line, centered CAPS section headings with a thin rule, bullets, and entry lines with a bold title ("Title - Employer | dates"). Sections run Summary, Skills, Experience, Education. DOCX uses Calibri and PDF uses Helvetica. The layout is the same for every resume and is not stored per resume.

## Known limits

- The resume model has no Projects, Certifications or Languages sections and no skill categories. They have to be entered as experience entries, education entries and plain skills, so a resume like the sample loses its grouped skills and separate sections.

- LinkedIn's signed-in selectors are unverified against a real account, and LinkedIn changes the URL before it redraws the job pane, so after switching jobs the panel may need "Read again".
- Numbers written as words ("doubled", "five") are not caught by the guard (plan decision 9).
- A run uses the models and prompts as written; nothing has been run against a real model yet, because no OpenRouter key was available while building. The retry, cost and schema handling are covered with stubbed replies only.
- Content scripts only exist on pages opened after the extension was installed or reloaded; reload the job page once after installing.

## Decisions waiting for a yes

Decisions 1 to 4 in `docs/PLAN.md` section 10 were settled. Decisions 5 to 10 were built as proposed and still need Matvey's yes: Tailor again replaces the record, a failed run with no scored version is not saved, the base resume is picked locally, coverage counts `src/**` only, numbers written as words are not caught, and contact details live on each resume.

## For Matvey to check

- `npm run live` with a real key, up to 3 times (phase 4 and phase 6 criteria).
- A real run from the side panel, closing and reopening the panel mid-run (phase 5).
- The Greenhouse, Lever and LinkedIn pages in Chrome, especially LinkedIn while signed in (phase 3).
- A real DOCX opened in Word and a real PDF in Chrome's viewer (phase 6), and the manual toolbar click of phase 1.

## Improvements: progress

- Phase 1, debug mode and timing: built. Settings has a "Debug mode" switch (off by default). While it is on, every model call (time, tokens, reasoning tokens, cost, outcome, the first 3000 characters of the reply when the call failed) and every page read is kept in `debugLog` (50 entries, newest first), shown in a Debug tab with "Copy report" and "Clear log". The log never holds the key or the request. The Job screen shows seconds per round while debug is on, and `npm run live` prints one line per call.

- Phase 2, replies that parse and faster calls: built, waiting only for the live before/after numbers. The scorer accepts a score off the scale (rounded and clamped to 0 to 100) and extra suggestions (cut to 8); the client finds JSON inside a code fence or a sentence, reports a cut-off reply as The model ran out of tokens before it finished (limit 2000), tells the model on a retry why its last reply was rejected, asks only for providers that support the schema (provider.require_parameters) and sends easoning.effort = minimal. The tailor reply no longer carries employers, titles, dates or education, so rule 2 holds by construction. SCORER_MAX_TOKENS is 2000.

- Phase 3, choosing models: built, waiting only for Matvey's live comparison. Settings offers the models that support structured output (from OpenRouter's public list) with their prices in the two model fields, warns when a typed id isn't in the list, falls back to plain inputs when the list can't be loaded, and has a Use recommended models button. The defaults in src/config.ts are unchanged until the comparison is done.

- Phase 4, reliable page reads: built, waiting for Matvey's check on his real LinkedIn. The content script waits up to 4 s (READ_WAIT_MS) for a single-page app to draw the job before it answers. A read that fails now says why: empty (the pane never filled), 	oo-short (a card with a stub description), 
ot-a-job, or missing (no script answered even after the panel injected one, which also means a tab opened before the install no longer needs a reload). Read again shows Tried again at 09:12:03: <reason>. LinkedIn matches every /jobs/* URL with a currentJobId (including /jobs/search-results/), has fallback selectors for the newer layout and an About the job heading fallback, and refuses a pane whose data-job-id is another job. With debug on, every read is in the Debug tab with its probes (counts and lengths, never page text). The job screen was split into ReadyJob, SiteReady and useJobRead. If LinkedIn still can't be read, turn on Debug mode, read the page, press Copy report in the Debug tab and send it: the selectors are adjusted from that report.

- Phase 5, any site: built, waiting for Matvey's manual check in Chrome. The manifest has the scripting permission and https://*/* as an optional host permission; the three sites stay required. A generic adapter (src/sites/generic.ts) reads any other https page: JSON-LD first, then the h1, og:site_name and the main/rticle element, and counts a page as a job only when it has structured data or at least two job words. Its script is built but registered on no page: the panel injects it when it opens on a page. When Chrome hides a tab's address (no access yet), the Job screen shows Resume Tailor can't see this page yet. with Allow on all sites, and Settings has the same switch with Stop allowing. Playwright can't click Chrome's permission dialog, so the grant is a manual check; the inject-and-read path is tested on a host the extension already sees.

- Phase 6, resume import: built, waiting for Matvey's import of two real files. Resumes has `Import resume`: a PDF (`unpdf`), a DOCX (`mammoth`), a `.txt` file or pasted text becomes text in the panel, one call on the tailor model (`src/importResume.ts`, purpose `import` in the debug log) reads it into the resume structure, and the draft opens in the normal form with `Imported. Check every field, then save.`, the cost, any numbers that are not in the file, and a `Left out` list for what the resume model has no place for (projects, languages). Nothing is saved before Save. The import works in the built extension under Chrome's extension CSP (the PDF and DOCX end-to-end cases build a real file with the project's own builders and import it). Files over 30000 characters are refused, not cut; a PDF with no text says so.

## Speed baseline

Waiting for Matvey: run `npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json` once with the current defaults (needs `OPENROUTER_API_KEY` in `.env`) and paste the per-call lines here with the date. This is the "before" for phases 2 and 3.

## Model comparison

Waiting for Matvey, at most 3 live runs on one fixture (each is capped at $0.10 by the loop). In PowerShell:

```powershell
$env:TAILOR_MODEL = "openai/gpt-4.1-mini";        $env:SCORER_MODEL = "google/gemini-2.5-flash"; npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json
$env:TAILOR_MODEL = "anthropic/claude-haiku-5.5"; $env:SCORER_MODEL = "openai/gpt-5.6-luna";     npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json
$env:TAILOR_MODEL = "anthropic/claude-sonnet-5.5"; $env:SCORER_MODEL = "openai/gpt-5.6-luna";    npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json
```

Paste the per-call lines and the final score and cost for each pair into this section, then say which pair to make the default. The first pair is also the "before" numbers for the speed baseline above.