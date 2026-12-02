import { browser } from "wxt/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepAlive } from "../../src/keepalive";

describe("keepAlive", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls the API every 20 seconds and stops when told", () => {
    const ping = vi.fn();
    const stop = keepAlive(ping);

    vi.advanceTimersByTime(19_999);
    expect(ping).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(ping).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(40_000);
    expect(ping).toHaveBeenCalledTimes(3);

    stop();
    vi.advanceTimersByTime(60_000);
    expect(ping).toHaveBeenCalledTimes(3);
  });

  it("asks Chrome for platform info by default", () => {
    const platformInfo = vi.spyOn(browser.runtime, "getPlatformInfo").mockResolvedValue(undefined);
    const stop = keepAlive();
    vi.advanceTimersByTime(20_000);
    expect(platformInfo).toHaveBeenCalledTimes(1);
    stop();
  });
});
