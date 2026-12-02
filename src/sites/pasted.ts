import type { JobPosting } from "../model";
import { adapterFor } from "./index";

export interface PastedFields {
  title: string;
  company: string;
  location: string;
  description: string;
}

// djb2: a short, stable id for the text. It only has to tell two pasted jobs apart.
function hashText(text: string): string {
  let hash = 5381;
  for (const char of text) hash = ((hash << 5) + hash + char.charCodeAt(0)) | 0;
  return (hash >>> 0).toString(16);
}

// On a job page the pasted job keeps that page's canonical url, so history finds it again.
export function buildPastedJob(fields: PastedFields, tabUrl: URL | null): JobPosting {
  const adapter = tabUrl && adapterFor(tabUrl);
  const url =
    tabUrl && adapter
      ? adapter.canonicalUrl(tabUrl)
      : `pasted:${hashText(`${fields.title}\n${fields.company}\n${fields.description}`)}`;
  return { url, site: "pasted", ...fields };
}
