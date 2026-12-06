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
  {
    name: "LinkedIn (newer layout)",
    url: "https://www.linkedin.com/jobs/search-results/?currentJobId=3900000005",
    fixture: "linkedin-job-search-results.html",
    title: "Platform Engineer",
    meta: "Zenith Cloud \u00b7 Lisbon, Portugal",
    resumeId: "resume-frontend",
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
    panel.getByText(
      "The job didn't finish loading. Wait a moment and read again, or paste the job text.",
    ),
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

test("a page on a job site that is not a job says so and offers the paste form", async ({
  context,
  openPanel,
}) => {
  const { tabId } = await openJobTab(context, "https://jobs.lever.co/paperlane", "broken-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();

  await expect(panel.getByText(/The job didn't finish loading/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Use this job" })).toBeVisible();
});

test("a card with a stub description says it is too short", async ({ context, openPanel }) => {
  const url = "https://www.linkedin.com/jobs/search/?currentJobId=3900000007";
  const { tabId } = await openJobTab(context, url, "linkedin-job-short.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();

  await expect(
    panel.getByText(/Found "Support Engineer", but the description is too short/),
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: "Use this job" })).toBeVisible();
});

test("Read again shows when it tried and why it failed, each time", async ({
  context,
  openPanel,
}) => {
  const url = "https://job-boards.greenhouse.io/fjordanalytics/jobs/4100000009";
  const { tabId } = await openJobTab(context, url, "broken-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();

  const failure = panel.getByRole("alert").filter({ hasText: "didn't finish loading" });
  await expect(failure).toBeVisible();
  await expect(failure).not.toContainText("Tried again");

  await panel.getByRole("button", { name: "Read again" }).click();
  await expect(failure).toContainText(/^Tried again at \d\d:\d\d:\d\d: /);
  const first = (await failure.textContent())?.match(/at (\d\d:\d\d:\d\d)/)?.[1];

  await panel.getByRole("button", { name: "Read again" }).click();
  // The old message is replaced while the page is read again, so the next one is a new answer.
  await expect(panel.getByText("Reading job", { exact: true })).toBeVisible();
  await expect(failure).toContainText(/^Tried again at \d\d:\d\d:\d\d: /);
  await expect
    .poll(async () => (await failure.textContent())?.match(/at (\d\d:\d\d:\d\d)/)?.[1])
    .not.toBe(first);
});

test("with debug on, every read lands in the Debug tab with its probes", async ({
  context,
  openPanel,
}) => {
  const { tabId } = await openJobTab(
    context,
    "https://www.linkedin.com/jobs/search-results/?currentJobId=3900000005",
    "linkedin-job-search-results.html",
  );
  const panel = await openPanel(tabId);
  await seedStorage(panel, { ...SEED, settings: makeSettings({ debug: true }) });
  await panel.reload();
  await expect(panel.getByText("Platform Engineer", { exact: true })).toBeVisible();

  await panel.getByRole("tab", { name: "Debug" }).click();
  await expect(panel.getByRole("heading", { name: "Page reads" })).toBeVisible();
  const row = panel.locator("tbody tr").first();
  await expect(row).toContainText("linkedin");
  await expect(row).toContainText("answered");
  await expect(row).toContainText("read");
  await expect(row).toContainText("heading About the job x1");
  await expect(row).not.toContainText("Zenith");
});

test("every site's script file exists in the build and can be injected into a tab", async ({
  context,
  openPanel,
}) => {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  for (const site of SITES.slice(0, 3)) {
    const { tabId } = await openJobTab(context, site.url, site.fixture);
    const file = `/content-scripts/${site.name.toLowerCase()}.js`;
    const injected = await worker.evaluate(
      async ({ id, path }) => {
        await chrome.scripting.executeScript({ target: { tabId: id }, files: [path] });
        return true;
      },
      { id: tabId, path: file },
    );
    expect(injected).toBe(true);
  }
  // A panel on the last tab still reads it, with two listeners now answering.
  const lever = SITES[1];
  const { tabId } = await openJobTab(context, lever.url, lever.fixture);
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();
  await expect(panel.getByText(lever.title, { exact: true })).toBeVisible();
});

test("a page on any other site is read by the generic script, injected when the panel asks", async ({
  context,
  openPanel,
}) => {
  // openrouter.ai is a site the extension can already see, so this runs without the optional permission.
  const url = "https://openrouter.ai/careers/backend-developer";
  const { tabId } = await openJobTab(context, url, "generic-og-job.html");
  // Seeded before the panel for this tab opens, so the very first read is the one the log records.
  await seedStorage(await openPanel(), { ...SEED, settings: makeSettings({ debug: true }) });
  const panel = await openPanel(tabId);

  await expect(panel.getByText("Backend Developer", { exact: true })).toBeVisible();
  await expect(panel.getByText("Brightway \u00b7 Amsterdam, Netherlands")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Tailor" })).toBeVisible();

  await panel.getByRole("tab", { name: "Debug" }).click();
  const row = panel.locator("tbody tr").first();
  await expect(row).toContainText("generic");
  await expect(row).toContainText("injected");
  await expect(row).toContainText("job words x");
});

test("a page that is not a job says so on any site", async ({ context, openPanel }) => {
  const url = "https://openrouter.ai/blog/new-docs";
  const { tabId } = await openJobTab(context, url, "generic-article.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();

  await expect(panel.getByText("This page doesn't look like a job posting.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Use this job" })).toBeVisible();
});

test("a site Chrome hides from the extension shows the access notice, with the paste form", async ({
  context,
  openPanel,
}) => {
  const url = "https://careers.example.org/jobs/backend";
  const { tabId } = await openJobTab(context, url, "generic-og-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, SEED);
  await panel.reload();

  await expect(panel.getByText("Resume Tailor can't see this page yet.")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Allow on all sites" })).toBeVisible();
  await panel.getByLabel("Job title").fill("Backend Developer");
  await panel.getByLabel("Company").fill("Brightway");
  await panel.getByLabel("Job text").fill("Build REST APIs in TypeScript and Node.js. ".repeat(8));
  await panel.getByRole("button", { name: "Use this job" }).click();
  await expect(panel.getByText("Brightway")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Tailor" })).toBeVisible();
});
