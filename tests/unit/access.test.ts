import { describe, expect, it, vi } from "vitest";
import { ALL_SITES_ORIGINS } from "../../src/config";
import {
  hasAllSitesAccess,
  requestAllSitesAccess,
  revokeAllSitesAccess,
  type PermissionsApi,
} from "../../src/access";

function fakeApi(contains = false): PermissionsApi {
  return {
    contains: vi.fn(() => Promise.resolve(contains)),
    request: vi.fn(() => Promise.resolve(true)),
    remove: vi.fn(() => Promise.resolve(true)),
  };
}

describe("all-sites access", () => {
  it("asks for every https site, once, as an origin pattern", () => {
    expect(ALL_SITES_ORIGINS).toEqual(["https://*/*"]);
  });

  it("reports whether the permission is held", async () => {
    expect(await hasAllSitesAccess(fakeApi(true))).toBe(true);
    expect(await hasAllSitesAccess(fakeApi(false))).toBe(false);
    const api = fakeApi();
    await hasAllSitesAccess(api);
    expect(api.contains).toHaveBeenCalledWith({ origins: ALL_SITES_ORIGINS });
  });

  it("requests the origin pattern, and removes it again", async () => {
    const api = fakeApi();
    expect(await requestAllSitesAccess(api)).toBe(true);
    expect(api.request).toHaveBeenCalledWith({ origins: ALL_SITES_ORIGINS });
    expect(await revokeAllSitesAccess(api)).toBe(true);
    expect(api.remove).toHaveBeenCalledWith({ origins: ALL_SITES_ORIGINS });
  });
});
