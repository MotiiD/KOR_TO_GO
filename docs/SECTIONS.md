# Sections

From Matvey, after the improvements build. This is the brief for `docs/PLAN_SECTIONS.md`.

## What I asked for

My real resumes have **Projects**, **Certifications** and **Languages**. Today I can't keep them: an import puts them under "Left out", and I would have to type them into the wrong fields by hand. I want them as real parts of a base resume, so that:

1. I can **create and edit** them in the Resumes form.
2. An **import** fills them from my PDF, DOCX or text.
3. The **tailored resume and the file** (DOCX and PDF) carry them, and the scorer sees them.
4. The honesty rules cover them: the tailor can't invent a project, a certification or a language.

## Changes to `docs/SPEC.md` this brief needs

`docs/SPEC.md` is the customer's requirement, so it changes only with Matvey's yes. The plan applies these edits in its first step.

- "Resumes": the form and the import cover "projects (name, link, bullets), certifications (name, issuer, date) and languages (name, level)", next to experience, skills and education.
- Step 3 "Tailor it": add "the wording and order of the bullets of each project".
- Rule 2: "The tailored resume must have exactly the same employers, job titles, dates, degrees and schools **and the same projects' names and links, certifications and languages** as the base resume."
- Rule 3 is unchanged and now also covers the new sections: every number in the tailored resume must appear in the base resume.
- "Our records": base resumes are "structured as above", which now includes these three sections.

## Not for now

- Skill categories (grouped skills such as "Languages: ...; Tools: ..."). Skills stay one flat list.
- Other sections (interests, publications, volunteering, awards). They stay under "Left out" in an import.
- Dates on projects.
- Letting the tailor add, drop or reorder projects, certifications or languages.
