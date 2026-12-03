import { expect, openJobTab, routeLlm, seedStorage, test } from "../helpers/extension";
import {
  makeFrontendResume,
  makeProfile,
  makeResume,
  makeScoreReply,
  makeSettings,
  makeTailorReply,
} from "../helpers/factories";
import { createLlmStub } from "../helpers/llmStub";

const LEVER_URL = "https://jobs.lever.co/paperlane/0b1c2d3e-0000-4000-8000-000000000002";
const frontend = makeFrontendResume();
const reply = makeTailorReply(frontend, {
  summary: "Frontend engineer who builds accessible React interfaces.",
});

test("a finished run is one row that can be marked applied, and reopening the job shows the record", async ({
  context,
  openPanel,
}) => {
  const step = { content: reply, costUsd: 0.002 };
  const stub = createLlmStub([
    step,
    { content: makeScoreReply(85), costUsd: 0.001 },
    step,
    { content: makeScoreReply(90), costUsd: 0.001 },
  ]);
  await routeLlm(context, stub);
  const { tabId } = await openJobTab(context, LEVER_URL, "lever-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, {
    settings: makeSettings(),
    profile: makeProfile(),
    resumes: [makeResume(), frontend],
  });
  await panel.reload();

  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Target reached · 85/100")).toBeVisible();

  await panel.getByRole("tab", { name: "History" }).click();
  const row = panel.getByRole("row", { name: /Frontend Engineer/ });
  await expect(panel.getByRole("row")).toHaveCount(2);
  await expect(row).toContainText("Paperlane");
  await expect(row).toContainText(/^.*\d{1,2} [A-Z][a-z]{2} \d{4}/);
  await expect(row).toContainText("85/100");
  await expect(row).toContainText("Frontend");
  await expect(row).toContainText("$0.003");
  const status = row.getByRole("combobox");
  await expect(status).toHaveValue("tailored");
  await status.selectOption("applied");

  await panel.reload();
  await panel.getByRole("tab", { name: "History" }).click();
  await expect(panel.getByRole("combobox")).toHaveValue("applied");

  // Reopening the job's page: the record shows, and nothing is called until Tailor is clicked.
  await panel.getByRole("tab", { name: "Job" }).click();
  await expect(panel.getByText("Target reached · 85/100")).toBeVisible();
  await expect(panel.getByText("applied", { exact: false }).first()).toBeVisible();
  expect(stub.calls).toHaveLength(2);

  await panel.getByRole("button", { name: "Tailor again" }).click();
  await expect(panel.getByText("Ready", { exact: true })).toBeVisible();
  expect(stub.calls).toHaveLength(2);

  // Tailor again replaces the record: still one row, status back to tailored.
  await panel.getByRole("button", { name: "Tailor", exact: true }).click();
  await expect(panel.getByText("Target reached · 90/100")).toBeVisible();
  expect(stub.calls).toHaveLength(4);
  await panel.getByRole("tab", { name: "History" }).click();
  await expect(panel.getByRole("row")).toHaveCount(2);
  await expect(panel.getByRole("combobox")).toHaveValue("tailored");
  await expect(panel.getByRole("row", { name: /Frontend Engineer/ })).toContainText("90/100");
});

test("a row opens its result in the Job tab, with a way back", async ({ context, openPanel }) => {
  const stub = createLlmStub([{ content: reply }, { content: makeScoreReply(88) }]);
  await routeLlm(context, stub);
  const { tabId } = await openJobTab(context, LEVER_URL, "lever-job.html");
  const panel = await openPanel(tabId);
  await seedStorage(panel, {
    settings: makeSettings(),
    profile: makeProfile(),
    resumes: [makeResume(), frontend],
  });
  await panel.reload();
  await panel.getByRole("button", { name: "Tailor" }).click();
  await expect(panel.getByText("Target reached · 88/100")).toBeVisible();

  await panel.getByRole("tab", { name: "History" }).click();
  await panel.getByRole("button", { name: "Frontend Engineer" }).click();
  await expect(panel.getByText("Target reached · 88/100")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Download DOCX" })).toBeVisible();
  await panel.getByRole("button", { name: "Back to this page" }).click();
  await expect(panel.getByText("Target reached · 88/100")).toBeVisible();
});
