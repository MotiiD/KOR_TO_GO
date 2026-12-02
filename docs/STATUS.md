# Status

Build 1 (Tailor) is in progress on the branch `build/tailor`. Phases 1 to 3 of 6 are done.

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

## Known limits

- LinkedIn's signed-in selectors are unverified against a real account, and LinkedIn changes the URL before it redraws the job pane, so after switching jobs the panel may need "Read again".