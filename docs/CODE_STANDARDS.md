# Code standards

## General

1. Keep it simple. Choose the plainest code that meets the spec.
2. Write comments only when the code can't say it itself, such as why a site selector looks odd.
3. Keep the README short: what it is, how to install, run and check it. No emojis.
4. No overly defensive code. Validate at the edges (LLM replies, page content, storage reads) and trust the types inside.
5. ALWAYS run tools through npm scripts (`npm run ...`). NEVER use `npx` one-offs or globally installed tools.
6. TypeScript strict mode. NEVER use `any`, and never use an `as` cast to silence an error.

## Structure

7. One way to do each thing. OpenRouter is reached only through `src/llm/openrouter.ts`, with the base URL written once and one function per operation. `chrome.storage` is reached only through `src/storage.ts`, with one function per record type.
8. Each module has one job and never borrows another module's private helpers. No circular imports. Shared test helpers live in `tests/helpers/`.
9. Write a literal once. The target score, the round cap, the cost cap, the retry count, the timeout and the default models live in `src/config.ts`.
10. Use the platform's own way first: WXT for entry points and messaging, the `chrome.*` APIs, React state and pdf-lib, before writing your own.
11. A function does one job. If its name needs "and", split it.
12. When you extend code that falls short of these rules, bring it up to standard first, in the same change.

## The tailor → score loop

13. Keep the parts apart: `tailor.ts` calls the tailor, `scorer.ts` calls the scorer, `honesty.ts` checks a tailored resume against its base, `loop.ts` runs the rounds, and `sites/<site>.ts` reads one site. Every site adapter has the same interface.
14. Code enforces the rules, not prompts. The honesty guard, the city rule, the target, the round cap, the cost cap, the "different models" check and the "no file while flags are open" check are all in code and tested. A prompt may mention a rule, but never as the only guard.
15. Prompts state goals, not scripted steps, and live in `src/prompts/` as plain text files.
16. Every LLM reply is parsed with a Zod schema. A reply that fails the schema counts as a failed call and is retried like one.
