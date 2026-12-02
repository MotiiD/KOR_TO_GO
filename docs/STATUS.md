# Status

Build 1 (Tailor) is in progress on the branch `build/tailor`. Phases 1 to 5 of 6 are done.

## Running it

```powershell
npm install
npm run e2e:install
npm run dev     # Chrome with the extension; click the toolbar icon for the side panel
npm run check   # lint, format, typecheck, unit tests with coverage, e2e
```

On a network that intercepts TLS, set `$env:NODE_OPTIONS="--use-system-ca"` before `npm run e2e:install`.

## Built

- Phase 2: base resume form and list (create, edit, delete; new resumes prefilled from the profile), Profile and Settings screen (the API key is a password field; the same model for both is refused), `useStored` hook, and the setup notice on the Job tab.
- Phase 1: WXT + React + TypeScript project, ESLint, Prettier, Vitest, Playwright and the Husky hook. `src/config.ts`, `src/model.ts`, `src/storage.ts`, `src/format.ts`. An empty branded side panel with four tabs. Test helpers (`llmStub`, `factories`, `extension`) and the fictional resume Alex Rivera.
- Phase 3: site adapters for LinkedIn, Greenhouse and Lever (`src/sites/`), three content scripts that answer `read-job`, `pickBaseResume`, the Job tab states Reading job and Ready with the resume switch and the paste form, and the known-job record with "Tailor again". Fixtures of job pages and job texts are in `tests/fixtures/`.

- Phase 4: the engine, with no UI. `src/llm/openrouter.ts` (retries, timeout, cost from usage data), `tailor.ts`, `scorer.ts`, the prompts, `resumeText.ts`, `city.ts`, `honesty.ts` (the guard for rules 2 to 6), `loop.ts` (target, 5 rounds, $0.10 cap with a forecast) and `changes.ts`. `npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json` runs it for real with `OPENROUTER_API_KEY` in `.env` (not yet run for real: no key was available while building).

- Phase 5: the background runs the loop (`src/runner.ts`, with `keepalive.ts` and recovery of an interrupted run), the Job tab shows live progress, and the result view (side-by-side highlights, changes, flags to approve or remove, gaps, reverts, cost). `runState.ts` and `approval.ts` hold the state labels and rule 4. Without a PDF yet, the state badge says `PDF ready` once no flag is pending.

## Known limits

- LinkedIn's signed-in selectors are unverified against a real account, and LinkedIn changes the URL before it redraws the job pane, so after switching jobs the panel may need "Read again".