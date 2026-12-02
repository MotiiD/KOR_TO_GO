# Resume Tailor

A Chrome extension that reads a job on LinkedIn, Greenhouse or Lever, tailors one of your base resumes to it, has a second model score it like an HR screening bot, repeats until the score reaches 80 or a cap is hit, and gives you an honest PDF. It talks only to OpenRouter.

## Install

Node 22 LTS and npm are required.

```powershell
npm install
npm run e2e:install
```

## Run

```powershell
npm run dev      # opens Chrome with the extension loaded
npm run build    # writes .output/chrome-mv3, load it unpacked at chrome://extensions
```

Click the toolbar icon to open the side panel. Enter your OpenRouter API key in Settings.

## Check

```powershell
npm run check    # lint, format, typecheck, unit tests with coverage, end-to-end tests
```

The pre-commit hook runs `npm run check`. See `docs/PROCESS.md` for the full workflow.
