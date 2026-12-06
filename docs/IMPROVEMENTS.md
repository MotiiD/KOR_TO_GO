# Improvements

From Matvey, after the first real runs of build 1. This is the brief for `docs/PLAN_IMPROVEMENTS.md`. Items 1 to 7 are work. Item 8 is a question that was answered and is not built.

## What I asked for

1. **Import a base resume.** Let me drop in a resume file or paste its text and save it as a base resume, so I don't type it by hand.
2. **Speed.** Say how long a check takes and make it faster.
3. **A format error.** A run stopped with "Stopped early. The model's reply did not match the expected format." Fix it.
4. **LinkedIn.** The panel says it can't read the page, and "Read again" seems to do nothing.
5. **A debug mode** so that problems like 3 and 4 can be understood from facts, not guesses.
6. **Any site.** Read a company's careers page too, not only LinkedIn, Greenhouse and Lever, without extra work on each site.
7. **Models.** Which models to use, and make that choice easy.
8. **A subscription instead of the API.** Answered: not possible, see "Not built".

## Changes to `docs/SPEC.md` this brief needs

`docs/SPEC.md` is the customer's requirement, so it changes only with Matvey's yes. The plan applies these edits in its first step.

- "Not for now": remove "Job sites other than LinkedIn, Greenhouse and Lever" and remove "Importing a resume from PDF, DOCX or plain text".
- "Read the job" (step 1): add "On any other careers page, read it as well as it can be read, and say so when it can't."
- "Resumes": add "I can create a base resume by importing a PDF, a DOCX or pasted text. The imported resume is a draft: nothing is saved until I have checked it and pressed Save."
- "Profile and settings": add "a debug switch, off by default".
- Rules: add "9. **Imports are checked by me.** An imported resume is never saved or used until I press Save. Every number in it must appear in the file; the ones that don't are listed for me." and "10. **The log never holds the key.** The debug log never holds the API key, and stays in `chrome.storage.local`."
- Rule 7 stays as it is. Reading a page never sends the page anywhere except, when I tailor, to OpenRouter.

## Not built

- **A Claude or ChatGPT subscription instead of the API.** Chat subscriptions don't give API access, and driving their websites from an extension breaks their terms and breaks whenever they change. The extension only talks to OpenRouter (`AGENTS.md`). The way to keep the cost low is a cheaper model (item 7) and a credit limit on the OpenRouter key, which is set in the OpenRouter dashboard.
- Anything else that isn't in the list above.
