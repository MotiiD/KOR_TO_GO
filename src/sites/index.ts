import { genericAdapter } from "./generic";
import { greenhouseAdapter } from "./greenhouse";
import { leverAdapter } from "./lever";
import { linkedinAdapter } from "./linkedin";
import type { SiteAdapter } from "./types";

// The named sites come first, so they never fall to the generic reader, which takes any https page.
export const adapters: SiteAdapter[] = [
  linkedinAdapter,
  greenhouseAdapter,
  leverAdapter,
  genericAdapter,
];

export function adapterFor(url: URL): SiteAdapter | undefined {
  return adapters.find((adapter) => adapter.matches(url));
}
