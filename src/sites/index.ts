import { greenhouseAdapter } from "./greenhouse";
import { leverAdapter } from "./lever";
import { linkedinAdapter } from "./linkedin";
import type { SiteAdapter } from "./types";

export const adapters: SiteAdapter[] = [linkedinAdapter, greenhouseAdapter, leverAdapter];

export function adapterFor(url: URL): SiteAdapter | undefined {
  return adapters.find((adapter) => adapter.matches(url));
}
