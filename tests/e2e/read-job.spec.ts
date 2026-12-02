import { expect, openJobTab, seedStorage, test } from "../helpers/extension";
import {
  makeFrontendResume,
  makeHistoryRecord,
  makeJob,
  makeProfile,
  makeResume,
  makeSettings,
} from "../helpers/factories";

const SEED = {
  settings: makeSettings(),
  profile: makeProfile(),
  resumes: [makeResume(), makeFrontendResume()],
};

const SITES = [
  {
    name: "Greenhouse",
    url: "https://job-boards.greenhouse.io/fjordanalytics/jobs/4100000001",
    fixture: "greenhouse-job.html",
    title: "Backend Developer",
    meta: "Fjord Analytics · Berlin, Germany",
    resumeId: "resume-backend",
  },
  {
    name: "Lever",
    url: "https://jobs.lever.co/paperlane/0b1c2d3e-0000-4000-8000-000000000002",
    fixture: "lever-job.html",
    title: "Frontend Engineer",
    meta: "Paperlane · Remote (Europe)",
    resumeId: "resume-frontend",
  },
  {
    name: "LinkedIn",
    url: "https://www.linkedin.com/jobs/search/?currentJobId=3900000001",
    fixture: "linkedin-job-search.html",
    title: "Data Engineer",
    meta: "Tessera Health · Tel Aviv, Israel",
    resumeId: undefined,
  },
] as const;

for (const site of SITES) {
  test(`${site.name}: the panel shows the job, the picked resume and the switch`, async ({
    context,
    openPanel,
  }) => {
    const { tabId } = await openJobTab(context, site.url, site.fixture);
    const panel = await openPanel(tabId);
    await seedStorage(panel, SEED);
    await panel.reload();

    await expect(panel.getByText(site.title, { exact: true })).toBeVisible();
    await expect(panel.getByText(site.meta)).toBeVisible();
    await expect(panel.getByText("Ready", { exact: true })).toBeVisible();
    const select = panel.getByLabel("Base resume");
    if (site.resumeId) await expect(select).toHaveValue(site.resumeId);
    await expect(panel.getByText(/^(Closest match|No clear match)/)).toBeVisible();

    const other = site.resumeId === "resume-frontend" ? "resume-backend" : "resume-frontend";
    await select.selectOption(other);
    await expect(panel.getByText("You switched from the suggested resume.")).toBeVisible();
  });
}

test("an unreadable page shows the message and the paste form, and pasting leads to Ready", async ({
  context,
  openPanel,
}) => {
  const url = "https://job-boards.greenhouse.io/fjordanalytics/jobs/4100000009";
  const { tabId } = await openJobTab(context, url, "broken-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();

  await expect(
    panel.getByText("Couldn't read this job. Reload the page, or paste the job text."),
  ).toBeVisible();
  await panel.getByRole("button", { name: "Use this job" }).click();
  await expect(panel.getByText("Title, company and the job text are required.")).toBeVisible();

  await panel.getByLabel("Job title").fill("Backend Developer");
  await panel.getByLabel("Company").fill("Fjord Analytics");
  await panel.getByLabel("Location").fill("Berlin, Germany");
  await panel.getByLabel("Job text").fill("Build REST APIs in TypeScript and Node.js. ".repeat(8));
  await panel.getByRole("button", { name: "Use this job" }).click();

  await expect(panel.getByText("Fjord Analytics · Berlin, Germany")).toBeVisible();
  await expect(panel.getByLabel("Base resume")).toHaveValue("resume-backend");
});

test("a job already in history shows the record and Tailor again, which reads the job", async ({
  context,
  openPanel,
}) => {
  const url = "https://jobs.lever.co/paperlane/0b1c2d3e-0000-4000-8000-000000000002";
  const { tabId } = await openJobTab(context, url, "lever-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, {
    ...SEED,
    history: [
      makeHistoryRecord({ url, job: makeJob({ url, title: "Frontend Engineer" }), score: 84 }),
    ],
  });
  await panel.reload();

  await expect(panel.getByText("84/100")).toBeVisible();
  await expect(panel.getByText("Ready", { exact: true })).toBeHidden();
  await panel.getByRole("button", { name: "Tailor again" }).click();
  await expect(panel.getByText("Paperlane · Remote (Europe)")).toBeVisible();
});

test("a page on a job site that is not a job offers the paste form", async ({
  context,
  openPanel,
}) => {
  const { tabId } = await openJobTab(context, "https://jobs.lever.co/paperlane", "broken-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();

  await expect(
    panel.getByText("This page isn't a LinkedIn, Greenhouse or Lever job."),
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: "Use this job" })).toBeVisible();
});
