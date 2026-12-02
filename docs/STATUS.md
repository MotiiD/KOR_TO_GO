# Status

Build 1 (Tailor) is in progress on the branch `build/tailor`. Phase 1 of 6 is done.

## Running it

```powershell
npm install
npm run e2e:install
npm run dev     # Chrome with the extension; click the toolbar icon for the side panel
npm run check   # lint, format, typecheck, unit tests with coverage, e2e
```

On a network that intercepts TLS, set `$env:NODE_OPTIONS="--use-system-ca"` before `npm run e2e:install`.

## Built

- Phase 1: WXT + React + TypeScript project, ESLint, Prettier, Vitest, Playwright and the Husky hook. `src/config.ts`, `src/model.ts`, `src/storage.ts`, `src/format.ts`. An empty branded side panel with four tabs. Test helpers (`llmStub`, `factories`, `extension`) and the fictional resume Alex Rivera.