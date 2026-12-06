import { browser } from "wxt/browser";
import { ALL_SITES_ORIGINS } from "./config";

// The three permission calls the panel needs, so tests can pass a fake instead of Chrome.
export interface PermissionsApi {
  contains: (query: { origins: string[] }) => Promise<boolean>;
  request: (query: { origins: string[] }) => Promise<boolean>;
  remove: (query: { origins: string[] }) => Promise<boolean>;
}

const chromePermissions: PermissionsApi = {
  contains: (query) => browser.permissions.contains(query),
  request: (query) => browser.permissions.request(query),
  remove: (query) => browser.permissions.remove(query),
};

const query = { origins: ALL_SITES_ORIGINS };

export const hasAllSitesAccess = (api: PermissionsApi = chromePermissions) => api.contains(query);

// Chrome only shows its dialog when this runs inside a click handler.
export const requestAllSitesAccess = (api: PermissionsApi = chromePermissions) =>
  api.request(query);

export const revokeAllSitesAccess = (api: PermissionsApi = chromePermissions) => api.remove(query);

// Calls onChange when any permission is granted or removed, so the panel can look again.
export function watchAccess(onChange: () => void): () => void {
  browser.permissions.onAdded.addListener(onChange);
  browser.permissions.onRemoved.addListener(onChange);
  return () => {
    browser.permissions.onAdded.removeListener(onChange);
    browser.permissions.onRemoved.removeListener(onChange);
  };
}
