# Plan: Sections

This plan adds Projects, Certifications and Languages to a base resume, as described in `docs/SECTIONS.md`, on top of builds 1 and 3, using the rules in `docs/CODE_STANDARDS.md` and the workflow in `docs/PROCESS.md`. It runs in 4 phases and a last step on the branch `build/sections`, cut from `build/improvements`. Each phase builds on the last, adds its own tests, leaves `npm run check` green, is reviewed by a fresh subagent and is committed. Nothing from build 2 (Autofill) is in here.

When it's done, Matvey imports a resume that has these three sections and sees them filled in the draft form, with only truly unplaceable text (interests, publications) left under "Left out". He saves it, tailors it to a job, and the result, the scorer's view and the DOCX and PDF all carry the new sections. Code still guarantees that the tailor can't invent a project, a certification or a language, or a number.

## 0. Before phase 1

- Read section 7, "Decisions", before approving. Everything in it is built as proposed unless you say otherwise.
- `git switch build/improvements`, then `git switch -c build/sections`.
- Apply the `docs/SPEC.md` edits listed in `docs/SECTIONS.md`, add the build to the table in `AGENTS.md` ("4. Sections", brief `docs/SECTIONS.md`, plan `docs/PLAN_SECTIONS.md`), and commit them first. Why first: the docs are the requirements, and the code is built against the updated ones.

## 1. Design

### 1.1 What changes, module by module

```
src/model.ts          Resume gets projects, certifications, languages (each defaults to [], see 1.2);
                      TailorReplySchema gets projects (bullets only); ResumeImportSchema gets the three sections
src/resumeText.ts     new lines for the three sections (the PDF, the DOCX and the scorer all read these lines)
src/honesty.ts        projects' bullets pass the same guard as experience bullets; the other two are copied from the base
src/changes.ts        project bullets are listed like experience bullets
src/pick.ts           project bullets count for the closest-resume match
src/importResume.ts   builds the three sections, with ids made in code
src/prompts/tailor.txt, import.txt   one line each
entrypoints/sidepanel/components/
  BulletsEditor.tsx   new: the bullet list editor, extracted from ResumeForm
  ResumeForm.tsx      Projects, Certifications and Languages blocks
  ResumeCompare.tsx   a Projects block next to Experience
tests/fixtures/resumes/alex-rivera-full.json   the fictional person with all three sections
```

Nothing in `docx.ts`, `pdf.ts`, `scorer.ts`, `approval.ts` or `storage.ts` changes, because they work from `resumeToLines`, the `Resume` type and its schema. Why this is the case: build 1 gave the file and the scorer one shared layout (`resumeToLines`), so adding sections there reaches all three at once, and a test per output proves it.

### 1.2 The record

```ts
Resume = {
  ...existing,
  projects:       { id; name; link; bullets: { id; text }[] }[],        // bullets: at least 1, like experience
  certifications: { id; name; issuer; date }[],
  languages:      { id; name; level }[],
}
```

Each new array is `z.array(...).default([])`. Why: resumes already saved in `chrome.storage.local`, and history records that contain them, have no such keys and must still load. A model test parses a stored resume without them. Required text fields use the same `required` rule as experience (name, issuer, language name); `link`, `date` and `level` may be empty.

### 1.3 How the file and the scorer see them

`resumeToLines` adds Projects after Experience, and Certifications and Languages after Education, in the order of decision 2; Summary, Skills, Experience and Education keep their place.

| Section | Heading | Lines |
|---|---|---|
| Projects | `PROJECTS` | a subheading `Name - link` (bold name), then one bullet per line |
| Certifications | `CERTIFICATIONS` | one subheading per entry: `Name - Issuer | date` (bold name) |
| Languages | `LANGUAGES` | one text line: `English (native), Portuguese (fluent)` |

A section with no entries adds nothing, as Skills does today. The unit tests for the PDF and the DOCX read the file back (`unpdf` and `jszip`) and check each section's text appears, and the one-page fit of the full fixture is checked, since a resume with three more sections may run to a second page, which is allowed (the PDF code already adds pages).

### 1.4 The tailor and the honesty guard

The tailor may reword and reorder a project's bullets, exactly as it does for experience, and nothing else.

```ts
TailorReplySchema = { headline; summary; city;
  experience: { id; bullets: { sourceId; text }[] }[],
  projects:   { id; bullets: { sourceId; text }[] }[],     // new
  skills: ...unchanged }
```

Why the reply has no project names, links, certifications or languages: the reply has nowhere to carry a changed one, which is how rule 2 already holds for employers (build 3). The guard builds the result from the base:

| Part | What the guard keeps | Rule |
|---|---|---|
| Project names and links, certifications, languages | Always the base values, in the base order | 2 |
| Project bullets | The reply's order and wording, matched by `sourceId` within that project. Unknown or repeated `sourceId` is dropped. A base bullet the reply left out is put back. A bullet with a number not in the base reverts to its base text. | 2, 3 |
| Unknown project id in the reply | Dropped and recorded | 2 |

The allowed-numbers set (`claimsText`) now includes project names, bullets, certification names, issuers and dates, and language levels, so a number that appears anywhere in the base is still allowed and an invented one is still reverted. The guard code for project bullets is the experience code reused: `guardExperience` becomes `guardBulletEntries`, which takes a list of `{ id, label, bullets }` entries, so there is one implementation (standard 7) and the existing experience tests keep passing unchanged.

`listChanges` lists project bullets the same way (`bullet-reworded` and `bullets-reordered` carry a label that is an employer or a project name). `ResumeCompare` gets a Projects block built like the Experience block.

### 1.5 The form

`ResumeForm.tsx` is already large, and the bullet editor in Experience is about 100 lines. Standard 12 says to bring code up to standard when extending it, so phase 2 first extracts `BulletsEditor` (add, remove, move up and down, the "Bullet n" labels and errors) and uses it for Experience and Projects. Then:

- **Projects:** name, link, bullets, with the same add, remove and move buttons as Experience.
- **Certifications:** name, issuer, date.
- **Languages:** name, level.

Validation reuses the schema: an empty name or issuer shows `Required` on the field, and a project with no bullet shows `Add at least one bullet`.

### 1.6 The import

`ResumeImportSchema` gets `projects: { name; link; bullets: string[] }[]`, `certifications: { name; issuer; date }[]` and `languages: { name; level }[]`. The prompt names them as places for that text, so Projects, Certifications and Languages are no longer sent to `leftOut`; interests, publications and the like still are. Ids are made in code (`proj-1`, `b-proj-1-1`, `cert-1`, `lang-1`). The number check already covers every field of the draft, so it is extended to read the three sections too.

### 1.7 Messages, states, storage

No new messages, states or storage keys: the sections live inside each `Resume`, which is already stored and validated.

### 1.8 LLM calls

| Call | Change | Failure handling |
|---|---|---|
| Tailor | The schema gains `projects`; the prompt says projects are reworded like experience and are facts apart from their bullets | unchanged (retries, Zod) |
| Import | The schema gains the three sections; the prompt names them | unchanged |
| Scorer | None; it reads `resumeToText`, which now has the sections | unchanged |

## 2. End-to-end tests

| File | What it proves |
|---|---|
| `resumes.spec.ts` | Create a resume with a project, a certification and a language in the form, save, edit, delete an entry; the field errors; import of the full fixture fills all three sections in the draft and leaves "Left out" empty or with only the unplaceable lines |
| `run.spec.ts` | A run on the full resume: the tailor reply rewrites a project bullet, the result shows the Projects block with highlights; a reply with an invented number in a project bullet is reverted; the scorer's request contains the three sections |
| `run.spec.ts` | The downloaded DOCX and PDF contain `PROJECTS`, `CERTIFICATIONS` and `LANGUAGES` and the entries |

## 3. How each point in the brief is checked

| Point | Checked by |
|---|---|
| 1. Create and edit | Phase 2 e2e and the form's field-error cases |
| 2. Import | Phase 4 unit tests (the stubbed model reply becomes a draft with the sections) and the import e2e |
| 3. Tailored resume, file and scorer | Phase 1 tests on `resumeToLines`, the PDF and the DOCX; phase 3 e2e on the result and the downloads |
| 4. Honesty | Phase 3 guard tests: a reply that invents or renames a project, certification or language changes nothing; a project bullet with a new number reverts |
| Saved resumes still load | Phase 1 model and storage tests |

## 4. Phases

### Phase 1: The record and the file

- [x] `ResumeSchema` has `projects`, `certifications` and `languages`, each defaulting to `[]`. A model test parses a resume without them, and a storage test loads a stored resume and a stored history record without them.
- [x] A project with no bullet, or an entry with an empty name, fails the schema with `Add at least one bullet` or `Required`.
- [x] `resumeToLines` and `resumeToText` render the three sections as in 1.3; a resume without them renders exactly as before (the existing tests pass unchanged).
- [x] The PDF and the DOCX of `alex-rivera-full.json`, read back, contain each section heading and its entries; the DOCX has real list bullets for project bullets.
- [x] The scorer's user message for the full fixture contains the three sections.
- [x] `pickBaseResume` counts project bullets (a unit test where only a project bullet shares words with the job).
- [x] `npm run check` passes

### Phase 2: The form

- [x] `BulletsEditor` is extracted and Experience uses it; the existing resume e2e tests pass unchanged.
- [x] Projects, Certifications and Languages blocks in `ResumeForm`: add, remove, move where there is more than one entry, field errors as in 1.5.
- [x] e2e: create a resume with one of each, save, reload, see them again in Edit; remove each; an empty certification name and a project with no bullet show their errors and don't save.
- [x] `npm run check` passes

### Phase 3: Tailor, guard and result

- [x] `TailorReplySchema` has `projects`; the tailor prompt mentions them; `tailor.test.ts` checks the request carries the projects.
- [x] `guardBulletEntries` is shared by experience and projects; all existing experience guard tests pass unchanged.
- [x] New guard tests: a project bullet reworded and reordered is kept; an unknown project id and an unknown `sourceId` are dropped and recorded; a left-out bullet comes back; a bullet with a new number reverts; extra project names, links, certifications and languages in the reply (sent as raw JSON) are ignored (Zod drops them) and the base values stay.
- [x] `claimsText` includes the three sections: a number from a certification date is allowed in a bullet, an invented one is not.
- [x] `listChanges` lists project bullets; `ResumeCompare` shows a Projects block with the same highlights as Experience.
- [x] e2e: a run on the full resume, the result's Projects block, the guard reverting an invented number in a project bullet, the DOCX and PDF downloads containing the three sections.
- [x] `npm run check` passes

### Phase 4: The import

- [x] `ResumeImportSchema` and the prompt gain the three sections; `importResume` builds them with unique ids; a stubbed reply for the full fixture becomes a draft that passes `ResumeSchema` and has all three.
- [x] The number check reads the three sections (a number only in a certification date that is not in the file is listed).
- [x] `leftOut` still returns unplaceable lines (a test with "Interests: chess").
- [x] e2e: importing the full fixture as pasted text fills Projects, Certifications and Languages in the draft form, and "Left out" shows only what the stub returned in it.
- [ ] Manual, by Matvey with his key: import his real resume that has these sections, and note what was misplaced.
- [x] `npm run check` passes

### Last step

- [x] A fresh subagent reviews the whole branch against `build/improvements`; its findings are fixed or reported.
- [x] `docs/STATUS.md` drops the "no Projects, Certifications or Languages" limit and records what is left (skill categories, other sections); `docs/TECH_STACK.md` and `README.md` are current.
- [x] `npm run check` passes

## 5. Standards check

- Standard 7 (one way per thing): one guard implementation for bullets, one layout function for the file and the scorer.
- Standard 9: no new fixed numbers.
- Standard 12: `ResumeForm` is brought up to standard (the extracted `BulletsEditor`) before it is extended.
- Standard 14: rules 2 and 3 for the new sections are in `honesty.ts` and tested, not in the prompt.
- Standard 16: the new reply fields are in the Zod schemas.

## 6. Risks

- A resume with many entries in the new sections may need a second PDF page. The PDF code adds pages, so nothing breaks, but a one-page resume is no longer guaranteed.
- A model may put a project under Experience, or a certification in `leftOut`. The draft is always checked by Matvey before saving, which is why import stays a draft.

## 7. Decisions

Each is built as proposed unless Matvey says otherwise.

1. **A new build and branch,** `build/sections`, because it changes the spec (rule 2 and the resume record).
2. **Section order in the file:** Summary, Skills, Experience, Projects, Education, Certifications, Languages. Projects follow Experience because they are the next-most relevant work; Certifications and Languages close the page.
3. **The tailor may reword and reorder a project's bullets, and nothing else.** It can't reorder, add or drop projects, certifications or languages. Letting it reorder projects by relevance is a small later change.
4. **Projects have a name, a link and bullets, with no dates.** A project with dates can be entered as an experience entry.
5. **Languages are free text** (`name` and `level`), not a fixed list of levels.
6. **Skill categories are not in this build.** Skills stay one flat list; grouped skills are the next candidate.
