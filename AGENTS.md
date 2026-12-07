# Resume Tailor

## The context

You are working with Matvey, a developer building this tool for his own job search. He is also using the project to learn Chrome extensions, LLM loops and agent-driven development, so every plan explains why each design choice was made, not only what it is.

The machine runs Windows. Use PowerShell. Every command in these docs must work there.

## Resume Tailor

Resume Tailor is a Chrome extension. It reads a job posting on LinkedIn, Greenhouse or Lever, tailors one of the user's base resumes to it, and has a second LLM, acting as an HR screening bot, score the result. It repeats until the score reaches 80 or a cap is hit, then gives the user an honest, tailored DOCX or PDF.

### Start here

IMPORTANT: before you plan, build or change anything, read each of these files in full:

1. `docs/SPEC.md`: what the user needs, in his words, with the rules the code must enforce and what is not for now.
2. `docs/TECH_STACK.md`: the folders, the tech, the models and the env vars.
3. `docs/CODE_STANDARDS.md`: the numbered rules every change follows.
4. `docs/PROCESS.md`: how to install, run and check the project, and how to plan, build, review and commit.
5. `docs/BRAND.md`: fonts, colors, surfaces and tone for the side panel.
6. `docs/STATUS.md`: what is built and how to run it.
7. `docs/PLAN.md` (and any `docs/PLAN_<NAME>.md`), once it exists: the current plan and which phases are done.

### Your role in the build

- The docs are the customer's requirements. Matvey is the customer.
- Matvey directs the work and reviews every plan before any code is written.
- You plan, build and check the work exactly as `docs/PROCESS.md` describes.

### The builds

Each build takes two steps:

1. "Please plan <the work> in docs/<NAME>.md" → you write `docs/PLAN_<NAME>.md` (for the first build: "Please plan the first build" → `docs/PLAN.md`). You write no code.
2. After Matvey's review: "Please implement the plan for <the work>".

| Build | Brief | Copied to | What it adds |
|---|---|---|---|
| 1. Tailor | `docs/SPEC.md` | `docs/PLAN.md` | Base resumes, profile and settings, reading the job on LinkedIn, Greenhouse and Lever, the tailor → score loop with the honesty guard, the resume file (DOCX or PDF), and the history |
| 2. Autofill | `docs/AUTOFILL.md` (written later as a brief) | `docs/PLAN_AUTOFILL.md` | Filling the application form on the same three sites, attaching the resume file and drafting free-text answers, never clicking Submit |
| 3. Improvements | `docs/IMPROVEMENTS.md` | `docs/PLAN_IMPROVEMENTS.md` | Debug mode, parsing fixes and speed, a model picker, reliable page reads, any careers site, resume import |
| 4. Sections | `docs/SECTIONS.md` | `docs/PLAN_SECTIONS.md` | Projects, certifications and languages in a base resume: form, import, tailoring with the honesty guard, the file and the scorer |

Build only what `docs/` asks for. Never build ahead: nothing from build 2 goes into build 1.

### Folders

- `entrypoints/`: the WXT entry points: the background service worker, the side panel React app, and one content script per job site.
- `src/`: the core logic: the OpenRouter client, tailor, scorer, loop, honesty guard, PDF and DOCX builders, site adapters, storage, prompts and config.
- `tests/`: unit tests, Playwright end-to-end tests, shared helpers, and fixtures (saved HTML of job pages and job texts, with a fictional person only).
- `scripts/`: `live.ts`, which runs the real loop against a job fixture.
- `docs/`: the documents listed above, plus plans and briefs.

### Repo rules

- One branch per build: `build/tailor`, `build/improvements`, `build/sections`, then `build/autofill`. Matvey merges to `main`.
- Never push.
- Never create accounts, servers or cloud resources. The extension talks only to OpenRouter.
