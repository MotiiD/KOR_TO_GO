import { browser } from "wxt/browser";
import { KEEPALIVE_INTERVAL_MS } from "./config";

// Chrome stops an idle extension service worker after 30 s; any extension API call resets that timer.
export function keepAlive(
  ping: () => unknown = () => browser.runtime.getPlatformInfo(),
): () => void {
  const timer = setInterval(ping, KEEPALIVE_INTERVAL_MS);
  return () => {
    clearInterval(timer);
  };
}
