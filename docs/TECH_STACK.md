# Tech stack

- **The extension (repo root):** one WXT project, Manifest V3, Chrome only. TypeScript 5 in strict mode, React 18 for the side panel (Chrome `sidePanel` API). All data in `chrome.storage.local`, reached only through `src/storage.ts`.
- **`entrypoints/`:** `background.ts` (service worker, runs the loop), `sidepanel/` (React app), one content script per named site (`linkedin.content.ts`, `greenhouse.content.ts`, `lever.content.ts`), and `generic.content.ts`, which is built but registered on no page and injected only when the panel is opened on one.
- **`src/`:** `llm/openrouter.ts` (the only OpenRouter client, base URL `https://openrouter.ai/api/v1`), `tailor.ts`, `scorer.ts`, `loop.ts`, `honesty.ts`, `pdf.ts` (pdf-lib), `docx.ts` (the `docx` package), `resumeFile.ts` (picks the format), `fileName.ts`, `sites/<site>.ts` (one adapter per site, same interface, plus `sites/generic.ts` for any other https page), `readJob.ts` (asks the tab, injects the script when none answers), `readFailure.ts`, `access.ts` (the all-sites permission), `debug.ts` (call traces and the copyable report), `importResume.ts` and `resumeSource.ts` (resume import), `numbers.ts` (the number check shared by the honesty guard and the import), `storage.ts`, `prompts/` (plain-text prompts), `config.ts` (every fixed number and default).
- **LLM:** OpenRouter only. Tailor default `openai/gpt-4.1-mini`, scorer default `google/gemini-2.5-flash`. Both change in Settings; the live script overrides them with `TAILOR_MODEL` and `SCORER_MODEL`. 60 s timeout and 2 retries per call. Every reply is validated with Zod. The cost of each call is read from OpenRouter's usage data.
- **`tests/`:** Vitest for unit tests (80% line coverage), Playwright for end-to-end tests with the built extension loaded in Chromium, the LLM stubbed and job pages served from saved HTML fixtures. Shared helpers in `tests/helpers/`.
- **`scripts/`:** `live.ts`, run with `npm run live`, which runs the real loop on a job fixture and prints each round, the score and the cost.
- **Fonts:** Inter and JetBrains Mono, bundled through `@fontsource` (no CDN).
- **Checks:** ESLint, Prettier, `tsc --noEmit`, Husky pre-commit hook.
- **Permissions:** `sidePanel`, `storage`, `scripting`; hosts for LinkedIn, Greenhouse, Lever and OpenRouter; `https://*/*` as an optional host permission, asked once from a button. The generic reader is a runtime-registered content script, injected only when the panel is opened on a page.
- **Resume import:** `unpdf` reads PDFs, `mammoth` reads DOCX, both in the side panel.
- **Debug log:** `debugLog` in `chrome.storage.local`, at most 50 entries, written only while the debug switch is on, never holding the API key or a request body.

Node 22 LTS, npm, TypeScript 5; the manifest is `package.json`. The only secret is `OPENROUTER_API_KEY` in `.env`, used by `scripts/live.ts` only; in the extension the key is entered in Settings. Everything must work on Windows with PowerShell.
