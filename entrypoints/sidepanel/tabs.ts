export const TABS = ["Job", "Resumes", "History", "Settings", "Debug"] as const;
export type Tab = (typeof TABS)[number];

// The Debug tab exists only while the debug switch is on.
export function visibleTabs(debug: boolean): Tab[] {
  return TABS.filter((tab) => tab !== "Debug" || debug);
}
