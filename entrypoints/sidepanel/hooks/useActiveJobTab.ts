import { useEffect, useState } from "react";
import { browser } from "wxt/browser";

export interface ActiveTab {
  id: number;
  url: URL;
}

// Playwright can't open the real side panel, so tests pass ?tabId= to say which tab is "the job".
function fixedTabId(): number | null {
  const value = new URLSearchParams(location.search).get("tabId");
  return value === null ? null : Number(value);
}

async function currentTab(): Promise<ActiveTab | null> {
  const id = fixedTabId();
  const tab =
    id === null
      ? (await browser.tabs.query({ active: true, currentWindow: true }))[0]
      : await browser.tabs.get(id);
  if (tab?.id === undefined || !tab.url) return null;
  return { id: tab.id, url: new URL(tab.url) };
}

// The tab the panel is about. URL changes cover LinkedIn's single-page navigation too.
export function useActiveJobTab(): ActiveTab | null {
  const [tab, setTab] = useState<ActiveTab | null>(null);

  useEffect(() => {
    const refresh = () => {
      currentTab().then(
        (next) => {
          setTab((previous) =>
            previous && next && previous.id === next.id && previous.url.href === next.url.href
              ? previous
              : next,
          );
        },
        () => {
          setTab(null);
        },
      );
    };
    refresh();
    browser.tabs.onActivated.addListener(refresh);
    browser.tabs.onUpdated.addListener(refresh);
    return () => {
      browser.tabs.onActivated.removeListener(refresh);
      browser.tabs.onUpdated.removeListener(refresh);
    };
  }, []);

  return tab;
}
