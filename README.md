# Resume Tailor

A Chrome extension that reads a job on LinkedIn, Greenhouse, Lever or any other careers page, tailors one of your base resumes to it, has a second model score it like an HR screening bot, repeats until the score reaches 80 or a cap is hit, and gives you an honest DOCX or PDF. It talks only to OpenRouter.

## Install

Node 22 LTS and npm are required.

```powershell
npm install
npm run e2e:install
```

If your network inspects TLS and `npm run e2e:install` fails with "unable to get local issuer certificate", run `$env:NODE_OPTIONS="--use-system-ca"` first.

## Run

```powershell
npm run dev      # opens Chrome with the extension loaded
npm run build    # writes .output/chrome-mv3, load it unpacked at chrome://extensions
```

1. Click the toolbar icon to open the side panel.
2. In Settings, enter your profile and your OpenRouter API key. The key stays in this browser. The tailor and the scorer must be different models.
3. In Resumes, create one or more base resumes, or import one from a PDF, a DOCX or pasted text. A resume can have experience, projects, skills, education, certifications and languages. An imported resume opens as a draft: check it, then save.
4. Open a job on LinkedIn, Greenhouse or Lever. The Job tab reads it and picks your closest resume. Click Tailor. For a job on any other site, click Allow on all sites once (in the Job tab or in Settings); Chrome asks once. The panel reads a page only while it is open on it.
5. When the run ends, check the changes, approve or remove any added skills, and download the file. DOCX is the default; change it in Settings, or pick PDF next to the Download button. Every run is saved in History.

If something goes wrong, turn on Debug mode in Settings. The Debug tab then shows every model call (time, tokens, cost, result) and every page read, and Copy report puts it in plain text. The log never holds your key.

To try the engine without the browser, copy `.env.example` to `.env`, fill in `OPENROUTER_API_KEY`, then run `npm run live -- --job tests/fixtures/jobs/backend-developer-berlin.json`. It prints each round, the score and the cost, and stops at $0.10.

## Check

```powershell
npm run check    # lint, format, typecheck, unit tests with coverage, end-to-end tests
```

The pre-commit hook runs `npm run check`. See `docs/PROCESS.md` for the full workflow.
