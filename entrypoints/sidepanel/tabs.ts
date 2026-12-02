export const TABS = ["Job", "Resumes", "History", "Settings"] as const;
export type Tab = (typeof TABS)[number];
