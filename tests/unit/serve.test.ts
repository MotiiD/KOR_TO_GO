import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { READ_DEBOUNCE_MS } from "../../src/config";
import { linkedinAdapter } from "../../src/sites/linkedin";
import { readWhenReady } from "../../src/sites/serve";
import { loadPage } from "../helpers/pages";

const URL_ = new URL("https://www.linkedin.com/jobs/search-results/?currentJobId=3900000005");

// A fresh copy of the fixture whose job pane is empty, as LinkedIn leaves it right after a click.
function undrawnPage(): { doc: Document; draw: () => void } {
  const full = loadPage("linkedin-job-search-results.html");
  const doc = loadPage("linkedin-job-search-results.html");
  const pane = doc.querySelector(".jobs-search__job-details--container");
  const drawn = full.querySelector(".jobs-search__job-details--container");
  pane?.replaceChildren();
  doc.title = "LinkedIn";
  return {
    doc,
    draw: () => {
      if (pane && drawn) pane.innerHTML = drawn.innerHTML;
    },
  };
}

describe("readWhenReady", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers at once for a page that is already readable", async () => {
    const attempt = await readWhenReady(
      linkedinAdapter,
      loadPage("linkedin-job-search-results.html"),
      URL_,
      4000,
    );
    expect(attempt.attempt.outcome).toBe("read");
    expect(attempt.waitedMs).toBe(0);
  });

  it("waits for the pane to be drawn, then answers with the job", async () => {
    const { doc, draw } = undrawnPage();
    const result = readWhenReady(linkedinAdapter, doc, URL_, 4000);

    await vi.advanceTimersByTimeAsync(1000);
    draw();
    await vi.advanceTimersByTimeAsync(READ_DEBOUNCE_MS + 50);

    const { attempt, waitedMs } = await result;
    expect(attempt.outcome).toBe("read");
    expect(attempt.job?.title).toBe("Platform Engineer");
    expect(waitedMs).toBeGreaterThanOrEqual(1000);
    expect(waitedMs).toBeLessThan(4000);
  });

  it("answers empty after the wait when the pane never appears", async () => {
    const { doc } = undrawnPage();
    const result = readWhenReady(linkedinAdapter, doc, URL_, 4000);
    await vi.advanceTimersByTimeAsync(4000);
    const { attempt, waitedMs } = await result;
    expect(attempt.outcome).toBe("empty");
    expect(waitedMs).toBe(4000);
  });

  it("does not wait at all when the wait is 0", async () => {
    const { doc } = undrawnPage();
    const { attempt, waitedMs } = await readWhenReady(linkedinAdapter, doc, URL_, 0);
    expect(attempt.outcome).toBe("empty");
    expect(waitedMs).toBe(0);
  });

  it("stops watching after it answers", async () => {
    const { doc, draw } = undrawnPage();
    const read = vi.spyOn(linkedinAdapter, "read");
    const result = readWhenReady(linkedinAdapter, doc, URL_, 4000);
    draw();
    await vi.advanceTimersByTimeAsync(READ_DEBOUNCE_MS + 50);
    await result;
    const calls = read.mock.calls.length;
    doc.body.append(doc.createElement("div"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(read.mock.calls.length).toBe(calls);
    read.mockRestore();
  });
});
