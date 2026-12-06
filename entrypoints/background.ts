import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { traceSink } from "../src/debug";
import { keepAlive } from "../src/keepalive";
import { runLoop } from "../src/loop";
import { StartRunRequestSchema } from "../src/messages";
import { createRunner } from "../src/runner";
import { score } from "../src/scorer";
import {
  appendDebugEntry,
  getProfile,
  getResumes,
  getRun,
  getSettings,
  saveHistoryRecord,
  saveRun,
} from "../src/storage";
import { tailor } from "../src/tailor";

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  const runner = createRunner({
    getSettings,
    getProfile,
    getResumes,
    getRun,
    saveRun,
    saveHistoryRecord,
    executeLoop: (input, settings, onProgress) => {
      const opts = { apiKey: settings.apiKey, onCall: traceSink(settings, appendDebugEntry) };
      return runLoop(input, {
        tailor: (tailorInput) => tailor(tailorInput, settings.tailorModel, opts),
        score: (job, resume) => score(job, resume, settings.scorerModel, opts),
        onProgress,
      });
    },
    keepAlive: () => keepAlive(),
    now: () => new Date(),
    newId: () => crypto.randomUUID(),
  });
  void runner.recoverInterruptedRun();

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const parsed = StartRunRequestSchema.safeParse(message);
    if (!parsed.success) return;
    void runner.start(parsed.data).then(({ reply }) => {
      sendResponse(reply);
    });
    // Keeps the message channel open for the async reply.
    return true;
  });
});
