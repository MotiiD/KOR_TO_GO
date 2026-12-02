import { describe, expect, it } from "vitest";
import { cityFor } from "../../src/city";
import { makeProfile } from "../helpers/factories";

const profile = makeProfile({
  willingCities: ["Berlin", "Tel Aviv", "Zürich"],
  openToRelocation: true,
});

describe("cityFor", () => {
  it("uses the job's city when it is on the willing list", () => {
    expect(cityFor("Berlin, Germany", profile, "Lisbon")).toBe("Berlin");
    expect(cityFor("Tel Aviv", profile, "Lisbon")).toBe("Tel Aviv");
  });

  it("ignores case, accents and a (Hybrid) or (On-site) suffix", () => {
    expect(cityFor("BERLIN", profile, "Lisbon")).toBe("BERLIN");
    expect(cityFor("Zurich, Switzerland", profile, "Lisbon")).toBe("Zurich");
    expect(cityFor("Berlin (Hybrid)", profile, "Lisbon")).toBe("Berlin");
    expect(cityFor("Tel Aviv (On-site), Israel", profile, "Lisbon")).toBe("Tel Aviv");
  });

  it("keeps the base city and adds relocation when the city is not on the list", () => {
    expect(cityFor("Munich, Germany", profile, "Lisbon")).toBe("Lisbon · Open to relocation");
  });

  it("keeps the base city alone when relocation is off", () => {
    expect(cityFor("Munich, Germany", { ...profile, openToRelocation: false }, "Lisbon")).toBe(
      "Lisbon",
    );
  });

  it("treats Remote as no city, even with a note in brackets", () => {
    expect(cityFor("Remote", profile, "Lisbon")).toBe("Lisbon · Open to relocation");
    expect(cityFor("Remote (Europe)", profile, "Lisbon")).toBe("Lisbon · Open to relocation");
    const remoteListed = { ...profile, willingCities: ["Remote"] };
    expect(cityFor("Remote", remoteListed, "Lisbon")).toBe("Lisbon · Open to relocation");
  });

  it("handles an empty location and does not repeat the relocation note", () => {
    expect(cityFor("", profile, "Lisbon")).toBe("Lisbon · Open to relocation");
    expect(cityFor("Munich", profile, "Lisbon · Open to relocation")).toBe(
      "Lisbon · Open to relocation",
    );
    expect(cityFor("Munich", profile, "")).toBe("Open to relocation");
  });
});
