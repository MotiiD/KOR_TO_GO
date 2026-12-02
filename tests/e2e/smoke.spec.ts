import { createLlmStub } from "../helpers/llmStub";
import { expect, routeLlm, test } from "../helpers/extension";

test("the panel shell shows the header and four tabs", async ({ openPanel }) => {
  const panel = await openPanel();
  await expect(panel.getByText("Resume Tailor")).toBeVisible();
  await expect(panel.getByRole("tab")).toHaveText(["Job", "Resumes", "History", "Settings"]);
});

test("a fetch from the service worker to OpenRouter is answered by the stub", async ({
  context,
  extensionId,
}) => {
  const stub = createLlmStub([{ content: { ok: true }, costUsd: 0.002 }]);
  await routeLlm(context, stub);

  const worker = context.serviceWorkers().find((w) => w.url().includes(extensionId));
  if (!worker) throw new Error("No service worker");
  const text = await worker.evaluate(async () => {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      body: JSON.stringify({ model: "tailor/model" }),
    });
    return response.text();
  });

  expect(text).toContain(String.raw`\"ok\":true`);
  expect(stub.calls).toHaveLength(1);
  expect(stub.calls[0]?.model).toBe("tailor/model");
});
