# Process

## Commands

- **Install:** `npm install`. This also installs the Husky pre-commit hook, which runs `npm run check`.
- **Dev:** `npm run dev`. WXT opens Chrome with the extension loaded and reloads it on change.
- **Build:** `npm run build`. Load `.output/chrome-mv3` as an unpacked extension at `chrome://extensions`.
- **Check:** `npm run check` runs everything, in this order:
  1. `npm run lint` (ESLint)
  2. `npm run format:check` (Prettier `--check`)
  3. `npm run typecheck` (`tsc --noEmit`)
  4. `npm run test:coverage` (Vitest, fails below 80% line coverage)
  5. `npm run e2e` (Playwright, built extension in Chromium, LLM stubbed, job pages from `tests/fixtures/`)
- **Live:** `npm run live -- --job tests/fixtures/jobs/<file>` runs the real loop with `OPENROUTER_API_KEY` from `.env` and prints each round's score, the final score and the cost.
- **Live smoke:** `npm run live:all` runs every job fixture, prints a summary and fails if a run fails. It never spends more than `LIVE_ALL_CAP_USD` (a job that could pass it is skipped). On a network that re-signs TLS (a company proxy), set `$env:NODE_USE_SYSTEM_CA = "1"` first so Node trusts the Windows certificate store.

## Planning

When asked to plan, write the plan to `docs/PLAN.md` (or `docs/PLAN_<NAME>.md` for a brief). Write no code.

1. Read every file in the read-first list in `AGENTS.md` in full.
2. Start with a one-paragraph summary: what the plan builds on, how many phases, and that each phase leaves `npm run check` green and is committed. Then a paragraph on what works when it's done.
3. Write the design: the modules, what each one is for and how they depend on each other, checked against `docs/CODE_STANDARDS.md`. Include the flow, a states table (State | Meaning | Label on screen | Color), the storage records, the messages between the side panel, the background and the content scripts, the LLM calls (model, Zod schema, failure handling), the prompts described by their goals, the side panel screens, the end-to-end tests, and how each criterion is checked. Explain why each choice was made: Matvey is learning from the plan.
4. Then 5–6 phases, each building on the last. Each phase has detailed `- [ ]` success criteria you can verify alone: tests and what they cover, commands and their expected output, and browser checks. End each phase with `- [ ] npm run check passes`.
5. Stop and wait for Matvey's review.

## Implementing

When asked to implement a plan, build every phase in order without stopping. For each phase:

1. Build it, with tests.
2. Check every criterion and fix what fails.
3. Review (below) and fix what the reviewer would block.
4. Tick off the criteria in the plan and update `docs/STATUS.md`.
5. Commit. The hook runs `npm run check`.

At the end, review the whole branch against `main`, fix what it finds, run `npm run check`, and report what the reviews found and what changed.

## Reviewing

The checks show the code works, not that it is fit to merge. Before every commit, a fresh subagent that didn't write the code reviews the diff against `docs/CODE_STANDARDS.md` and `docs/SPEC.md` as a strict senior engineer deciding whether to merge the PR. Fix everything it would block the PR for. If you disagree with a finding, report it to Matvey instead of skipping it quietly.

## Rules

- Add tests with every change.
- Tests never call a real model. Use the stub in `tests/helpers/`.
- Outside a plan, commit each change once it is checked and reviewed.
- Run `npm run check` before handing any work over.
- Never use `--no-verify`.
- Never lower the coverage threshold, turn off a lint rule or exclude a file to get green. Stop and ask instead.
- Keep `docs/STATUS.md` up to date.
- Work on the build's branch (`build/tailor`, `build/autofill`). Never push.
- Never put real personal data in fixtures, tests or commits. Fixtures use a fictional person.
- Never commit `.env`.
- Live runs: at most 3 per phase, each capped at $0.10 by the loop itself.
- Everything must work on Windows with PowerShell.
