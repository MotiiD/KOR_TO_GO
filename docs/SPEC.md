# Resume Tailor

From Matvey, a developer looking for work and the only user of this tool.

## How applying works today

1. I find a job on LinkedIn, Greenhouse or Lever.
2. I pick one of my resumes, the closest one, and either send it as it is or edit it by hand.
3. I fill the application form by hand: name, email, phone, city, LinkedIn URL, resume file, and sometimes a cover letter or a "why us" answer.
4. Many applications come back as rejections, and many of those are decided by an AI screening bot, not a person.

What goes wrong:

- The title on my resume doesn't match the job title, so the screener decides I'm applying for a different role.
- The city on my resume doesn't match the job's city, so I'm filtered out as non-local, even for cities I'd happily move to.
- The AI screener scores my resume low because the job's keywords and priorities aren't visible in it, even when I have the experience.
- Editing a resume for every job takes too long, and when I rush it I'm tempted to overstate things.

## The first build

We want Resume Tailor to tailor my resume to each job the way a careful career coach would: honestly, using only what I've really done, but saying it in the job's language. For each job it should:

1. **Read the job.** On a LinkedIn, Greenhouse or Lever job page, read the job title, company, location and full description. On any other careers page, read it as well as it can be read. If the page can't be read, say so and let me paste the job text.
2. **Pick a base resume.** Choose the one of my base resumes that best matches the job, show which one and why in one line, and let me switch to another before it starts.
3. **Tailor it.** The tailor model rewrites the resume for this job: the headline title, the summary, the wording and order of the bullets of each experience entry and project, the order of skills, and the city (by the city rule below).
4. **Score it.** A different model, the scorer, acts as an HR/ATS screening bot. It sees only the job and the tailored resume, as a real screener would. It returns a score from 0 to 100, a list of what to change to raise it without lying, and a separate list of what the job asks for that no rewording can honestly fix.
5. **Repeat.** The tailor gets the scorer's list and tries again. The loop stops at the first round that scores 80 or more, after 5 rounds, or when the run has cost $0.10, whichever comes first.
6. **Show the result.** Show the best-scoring version, its score, the remaining gaps the scorer listed, what the job asks for that my resume doesn't show, every change from the base resume, and every flag I must approve.
7. **Make the file.** After I approve or remove every flag, generate the resume as a DOCX or a PDF, named `<FirstName>_<LastInitial>_<Job_Title>.<docx|pdf>`, for example `Matvey_D_Backend_Developer.docx`, and let me download it. DOCX is the default; I set the default in Settings and can switch the format for a single download.
8. **Remember it.** Save the job, the resume used, the final version, the score and the cost to my history.

Our goal: every application I send carries a resume that a screening bot scores 80 or more and that I'd be comfortable defending in an interview.

## How it organizes its work

- One job at a time, started by me from the side panel. Nothing runs on its own.
- Each round is two calls: one to the tailor, then one to the scorer.
- A call that fails or returns a reply that doesn't match the expected format is retried 2 times. If it still fails, the run stops, shows the error, and keeps the best version so far if there is one.
- If I open a job that is already in my history (same URL), the panel shows that record and a "Tailor again" button. It never starts a second run on its own.

## What the team needs to see

The "team" is me. Everything is in a Chrome side panel that stays open next to the job page.

- **Job:** the title, company and location it read, and the base resume it picked, with a switch.
- **Live progress:** each round as it happens: `Round 3 of 5: tailoring`, then `Round 3 of 5: 74/100`, with the cost so far.
- **Run states**, each with a clear label: Reading job, Ready, Tailoring, Scoring, Target reached, Best of 5 rounds, Cost limit reached, Needs your approval, File ready, Failed.
- **Result:** the best version side by side with the base, the changes highlighted, the flags to approve or remove, the score, the remaining gaps and the total cost.
- **Resumes:** a form to create and edit base resumes: contact details, headline title, city, summary, experience (employer, title, dates, bullets), projects (name, link, bullets), skills, education, certifications (name, issuer, date) and languages (name, level). I can also create a base resume by importing a PDF, a DOCX or pasted text. The imported resume is a draft: nothing is saved until I have checked it and pressed Save.
- **Profile and settings:** my OpenRouter API key, the tailor and scorer models, the resume file format (DOCX by default, or PDF), the cities I'm willing to work in, whether I'm open to relocation, and a debug switch, off by default.
- **History:** one row per job: company, job title, date, final score, resume used, cost and status (tailored, applied, rejected). I set applied and rejected myself. I can search the rows by company, job title or resume name and filter them by status, and a summary shows the number of jobs, the average score and the total cost of the rows shown.

## Rules

1. **Target and caps.** The target is 80/100, at most 5 rounds and at most $0.10 per job. The system must stop the loop at whichever comes first, even if the tailor or the scorer asks for more rounds.
2. **No invented history.** The tailored resume must have exactly the same employers, job titles, dates, degrees and schools as the base resume, and the same project names and links, certifications and languages. The system must revert any change to these to the base, even if the tailor makes it or the scorer suggests it.
3. **No invented numbers.** Every number in the tailored resume (percentages, amounts, counts, years) must appear in the base resume. The system must revert any bullet that adds a new number, even if the tailor writes it.
4. **Close skills only, and only with approval.** The tailor may add a skill only if it names a skill from the base resume that it sits close to (for example PostgreSQL when I have MySQL). The system must drop any added skill that doesn't name an existing one, or that is a different kind of technology from the one it names (HTML next to TypeScript), and must flag every added skill as "Needs your approval". No file is made until every flag is approved or removed, even if the score is above 80.
5. **The city rule.** The city may change to the job's city only if that city is on my "willing to work in" list. Otherwise my own city stays, with "Open to relocation" added if I turned that on. The system must enforce this, even if the tailor changes the city.
6. **The headline may change.** The headline title at the top of the resume may change to match the job title, since it states the role I'm applying for, not a past job.
7. **The key stays local.** My OpenRouter API key is kept only in `chrome.storage.local`. The system must never sync it, log it or send it anywhere except OpenRouter.
8. **Different models.** The tailor and the scorer must be different models. Settings must refuse to save the same model for both.
9. **Imports are checked by me.** An imported resume is never saved or used until I press Save. Every number in it must appear in the file; the ones that don't are listed for me.
10. **The log never holds the key.** The debug log never holds the API key, and stays in `chrome.storage.local`.

## Our records

All my data lives in the extension's `chrome.storage.local`:

- **Base resumes:** one or more, structured as above.
- **Profile:** name, email, phone, city, LinkedIn URL, the cities I'm willing to work in, and the relocation switch.
- **Settings:** the API key, the two models, the resume file format and the debug switch.
- **History:** one record per job, with its final resume, score, cost and status.
- **Debug log:** the latest 50 model calls and page reads, written only while the debug switch is on. It never holds the key or a request.

Test fixtures in `tests/fixtures/` use a fictional person only. My real resumes and profile never go into the repo.

## Not for now

- **Autofill.** It comes in the next build (`docs/AUTOFILL.md`). What is already decided for it: it fills the standard fields from my profile and attaches the resume file, drafts free-text answers with the LLM and highlights them for me to check, and never clicks Submit.
- Submitting applications automatically.
- Languages other than English, and right-to-left resumes.
- Any output other than DOCX and PDF.
- Accounts, a server, or syncing between devices.
- Browsers other than Chrome.
