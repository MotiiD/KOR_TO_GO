import { readFileSync } from "node:fs";
import type { BrowserContext, Page } from "@playwright/test";
import { extractText, getDocumentProxy } from "unpdf";
import { expect, openJobTab, routeLlm, seedStorage, test } from "../helpers/extension";
import {
  makeFrontendResume,
  makeFullResume,
  makeHistoryRecord,
  makeProfile,
  makeResume,
  makeScoreReply,
  makeSettings,
  makeTailorReply,
} from "../helpers/factories";
import { createLlmStub, messagesOf, type StubStep } from "../helpers/llmStub";
import JSZip from "jszip";

const LEVER_URL = "https://jobs.lever.co/paperlane/0b1c2d3e-0000-4000-8000-000000000002";
const frontend = makeFrontendResume();
const withVue = makeTailorReply(frontend, {
  summary: "Frontend engineer who builds accessible React interfaces.",
  skills: [
    ...frontend.skills.map((name) => ({ name, closeTo: null })),
    { name: "Vue", closeTo: "React" },
  ],
});

function tailorStep(costUsd = 0.002): StubStep {
  return { content: withVue, costUsd };
}

function scoreStep(score: number, costUsd = 0.001): StubStep {
  return { content: makeScoreReply(score, [`Gap after ${score}`]), costUsd };
}

async function openJobPanel(
  context: BrowserContext,
  openPanel: (tabId?: number) => Promise<Page>,
): Promise<Page> {
  const { tabId } = await openJobTab(context, LEVER_URL, "lever-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, {
    settings: makeSettings(),
    profile: makeProfile(),
    resumes: [makeResume(), frontend],
  });
  await panel.reload();
  await expect(panel.getByLabel("Base resume")).toHaveValue(frontend.id);
  return panel;
}

test("Target reached: progress shows each round, then the result waits for approval", async ({
  context,
  openPanel,
}) => {
  const stub = createLlmStub([tailorStep(), scoreStep(72), tailorStep(), scoreStep(85)]);
  await routeLlm(context, stub, 300);
  const panel = await openJobPanel(context, openPanel);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Round 1 of 5: tailoring")).toBeVisible();
  await expect(panel.getByText("Round 1 of 5: scoring")).toBeVisible();
  await expect(panel.getByText("Round 1: 72/100")).toBeVisible();
  await expect(panel.getByText("Round 2 of 5: tailoring")).toBeVisible();

  await expect(panel.getByText("Target reached · 85/100")).toBeVisible();
  await expect(panel.locator(".score-ring")).toContainText("85");
  await expect(panel.getByText("1 skill needs your approval")).toBeVisible();
  await expect(panel.getByText("Cost: $0.006")).toBeVisible();
  await expect(panel.getByText("Gap after 85")).toBeVisible();
  await expect(panel.getByText("Skill added: Vue")).toBeVisible();
  await expect(panel.getByText("Summary rewritten")).toBeVisible();
  await expect(panel.locator("ins.diff").first()).toBeVisible();
  await expect(panel.locator("del.diff").first()).toBeVisible();
  expect(stub.calls).toHaveLength(4);

  await expect(panel.getByRole("button", { name: /^Download/ })).toHaveCount(0);

  await panel.getByRole("button", { name: "Approve" }).click();
  await expect(panel.getByText("File ready", { exact: true })).toBeVisible();

  // DOCX is the default format.
  await expect(panel.getByLabel("File format")).toHaveValue("docx");
  const [docx] = await Promise.all([
    panel.waitForEvent("download"),
    panel.getByRole("button", { name: "Download DOCX" }).click(),
  ]);
  expect(docx.suggestedFilename()).toBe("Alex_R_Frontend_Engineer.docx");
  expect(
    readFileSync(await docx.path())
      .subarray(0, 2)
      .toString("latin1"),
  ).toBe("PK");

  await panel.getByLabel("File format").selectOption("pdf");
  const [pdf] = await Promise.all([
    panel.waitForEvent("download"),
    panel.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe("Alex_R_Frontend_Engineer.pdf");
  expect(
    readFileSync(await pdf.path())
      .subarray(0, 4)
      .toString("latin1"),
  ).toBe("%PDF");
});

test("Best of 5 rounds: 10 calls and the best score is kept", async ({ context, openPanel }) => {
  const scores = [66, 70, 68, 61, 69];
  const stub = createLlmStub(scores.flatMap((s) => [tailorStep(), scoreStep(s)]));
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Best of 5 rounds · 70/100")).toBeVisible();
  expect(stub.calls).toHaveLength(10);
});

test("Cost limit reached: stops before a call would pass $0.10", async ({ context, openPanel }) => {
  const stub = createLlmStub([
    tailorStep(0.03),
    scoreStep(50, 0.03),
    tailorStep(0.03),
    scoreStep(50, 0.03),
  ]);
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Cost limit reached · 50/100")).toBeVisible();
  await expect(panel.getByText("Cost: $0.090")).toBeVisible();
  expect(stub.calls).toHaveLength(3);
});

test("Failed: three unreadable replies stop the run and show the error", async ({
  context,
  openPanel,
}) => {
  const broken: StubStep = { rawContent: "not json" };
  const stub = createLlmStub([broken, broken, broken, broken]);
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Failed", { exact: true })).toBeVisible();
  await expect(
    panel.getByText("The model's reply did not match the expected format"),
  ).toBeVisible();
  expect(stub.calls).toHaveLength(3);
});

test("a failed Tailor again shows its error above the old result", async ({
  context,
  openPanel,
}) => {
  const broken: StubStep = { rawContent: "not json" };
  const stub = createLlmStub([broken, broken, broken]);
  await routeLlm(context, stub);
  const { tabId } = await openJobTab(context, LEVER_URL, "lever-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, {
    settings: makeSettings(),
    profile: makeProfile(),
    resumes: [makeResume(), frontend],
    history: [makeHistoryRecord({ url: LEVER_URL, date: "2020-01-01T00:00:00Z", score: 84 })],
  });
  await panel.reload();

  await panel.getByRole("button", { name: "Tailor again" }).click();
  await panel.getByRole("button", { name: "Tailor", exact: true }).click();
  await expect(
    panel.getByText("The model's reply did not match the expected format"),
  ).toBeVisible();
  await expect(panel.getByText("Failed", { exact: true })).toBeVisible();
  await expect(panel.getByText("Target reached · 84/100")).toBeVisible();
  expect(stub.calls).toHaveLength(3);
});

test("a dishonest tailor reply is repaired by the guard, in the result and in the files", async ({
  context,
  openPanel,
}) => {
  // The model may still send employers and dates; the reply schema drops them before the guard sees them.
  const dishonest = {
    ...makeTailorReply(frontend, {
      headline: "Senior Frontend Engineer",
      summary: "Frontend engineer who saved $7M a year.",
      city: "Munich",
    }),
    experience: frontend.experience.map((entry) => ({
      id: entry.id,
      employer: "Globex",
      title: "CTO",
      start: "2010",
      end: "2012",
      bullets: entry.bullets.map((b) => ({ sourceId: b.id, text: `${b.text} Cut costs by 75%.` })),
    })),
  };
  const stub = createLlmStub([{ content: dishonest }, scoreStep(90)]);
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Target reached · 90/100")).toBeVisible();
  await expect(panel.getByText("The guard reverted")).toBeVisible();
  await expect(panel.getByText(/Kept the employer/)).toHaveCount(0);
  await expect(panel.getByText(/^Reverted a bullet that added a number/)).toBeVisible();
  await expect(panel.getByText(/^Kept your summary/)).toBeVisible();
  await expect(
    panel.getByText("Kept the city Lisbon · Open to relocation: the tailor wanted Munich"),
  ).toBeVisible();

  await panel.getByLabel("File format").selectOption("pdf");
  const [download] = await Promise.all([
    panel.waitForEvent("download"),
    panel.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(await download.path())));
  const { text } = await extractText(pdf, { mergePages: true });
  expect(text).toContain("Paperlane");
  expect(text).toContain("Senior Frontend Engineer");
  expect(text).toContain("Lisbon · Open to relocation");
  for (const invented of ["Globex", "CTO", "75%", "$7M", "Munich"]) {
    expect(text).not.toContain(invented);
  }
});

test("Removing a flagged skill makes no call, keeps the score and says so", async ({
  context,
  openPanel,
}) => {
  const stub = createLlmStub([tailorStep(), scoreStep(85)]);
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("1 skill needs your approval")).toBeVisible();
  await panel.getByRole("button", { name: "Remove" }).click();

  await expect(panel.getByText("Scored before you removed 1 skill")).toBeVisible();
  await expect(panel.getByText("Target reached · 85/100")).toBeVisible();
  await expect(panel.getByText("File ready", { exact: true })).toBeVisible();
  expect(stub.calls).toHaveLength(2);
});

test("a fenced scorer reply with nine suggestions and a decimal score still completes the run", async ({
  context,
  openPanel,
}) => {
  const nine = Array.from({ length: 9 }, (_, i) => `Change ${i + 1}`);
  const seven = Array.from({ length: 7 }, (_, i) => `Missing ${i + 1}`);
  const fenced: StubStep = {
    rawContent: `Here you go:\n\`\`\`json\n${JSON.stringify({ score: 84.4, suggestions: nine, missing: seven })}\n\`\`\``,
  };
  const stub = createLlmStub([tailorStep(), fenced]);
  await routeLlm(context, stub);
  const panel = await openJobPanel(context, openPanel);

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Target reached · 84/100")).toBeVisible();
  await expect(panel.getByText("Failed", { exact: true })).toHaveCount(0);
  await expect(panel.getByText("Change 8")).toBeVisible();
  await expect(panel.getByText("Change 9")).toHaveCount(0);
  await expect(panel.getByText("Not in your resume")).toBeVisible();
  await expect(panel.getByText("Missing 5")).toBeVisible();
  await expect(panel.getByText("Missing 6")).toHaveCount(0);
  expect(stub.calls).toHaveLength(2);
});

test("a run on a resume with projects, certifications and languages carries them to the result, the scorer and both files", async ({
  context,
  openPanel,
}) => {
  const full = makeFullResume();
  const [route, ...otherProjects] = makeTailorReply(full).projects;
  if (!route) throw new Error("no project in the fixture");
  const reply = makeTailorReply(full, {
    projects: [
      {
        ...route,
        bullets: [
          {
            sourceId: "b-route-1",
            text: "Open source route planner written in TypeScript with 150 GitHub stars.",
          },
          {
            sourceId: "b-route-2",
            text: "Added a PostgreSQL cache that made repeated routes 9 times faster.",
          },
        ],
      },
      ...otherProjects,
    ],
  });
  const stub = createLlmStub([{ content: reply, costUsd: 0.002 }, scoreStep(90)]);
  await routeLlm(context, stub);
  const { tabId } = await openJobTab(context, LEVER_URL, "lever-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, { settings: makeSettings(), profile: makeProfile(), resumes: [full] });
  await panel.reload();
  await panel.getByRole("button", { name: "Tailor" }).click();

  await expect(panel.getByText("Target reached \u00b7 90/100")).toBeVisible();
  await expect(panel.getByText("File ready", { exact: true })).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Projects" })).toHaveCount(2);
  await expect(panel.getByText("1 bullet reworded")).toBeVisible();
  await expect(panel.locator("ins.diff", { hasText: "written" }).first()).toBeVisible();
  await expect(panel.getByText(/^Reverted a bullet that added a number/)).toBeVisible();

  const scorerRequest = messagesOf(stub.calls[1]).user;
  expect(scorerRequest).toContain("PROJECTS");
  expect(scorerRequest).toContain("written in TypeScript");
  expect(scorerRequest).not.toContain("9 times faster");
  expect(scorerRequest).toContain(
    "AWS Certified Developer - Associate - Amazon Web Services | 2023",
  );
  expect(scorerRequest).toContain("English (Fluent), Portuguese (Native), Spanish");

  const [docx] = await Promise.all([
    panel.waitForEvent("download"),
    panel.getByRole("button", { name: "Download DOCX" }).click(),
  ]);
  const zip = await JSZip.loadAsync(readFileSync(await docx.path()));
  const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
  for (const expected of [
    "PROJECTS",
    "Route Planner",
    "written in TypeScript",
    "CERTIFICATIONS",
    "Professional Scrum Master I",
    "LANGUAGES",
    "Portuguese (Native)",
  ]) {
    expect(xml).toContain(expected);
  }
  expect(xml).not.toContain("9 times faster");

  await panel.getByLabel("File format").selectOption("pdf");
  const [pdfDownload] = await Promise.all([
    panel.waitForEvent("download"),
    panel.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(await pdfDownload.path())));
  const { text } = await extractText(pdf, { mergePages: true });
  for (const expected of [
    "PROJECTS",
    "Invoice Bot",
    "CERTIFICATIONS",
    "Amazon Web Services",
    "LANGUAGES",
    "English (Fluent)",
  ]) {
    expect(text).toContain(expected);
  }
});
