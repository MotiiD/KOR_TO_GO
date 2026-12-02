import type { Profile } from "./model";

const RELOCATION = "Open to relocation";

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

// "Berlin, Germany" -> "Berlin"; "Munich (Hybrid)" -> "Munich"; "Remote (Europe)" -> "Remote".
function jobCity(location: string): string {
  return (location.split(",")[0] ?? "").replace(/\([^)]*\)/g, "").trim();
}

// The city rule: the job's city only if it is on the willing list, else the base city (with relocation if on).
export function cityFor(jobLocation: string, profile: Profile, baseCity: string): string {
  const city = jobCity(jobLocation);
  const willing = profile.willingCities.map(normalize);
  if (city !== "" && normalize(city) !== "remote" && willing.includes(normalize(city))) return city;
  if (!profile.openToRelocation || baseCity.includes(RELOCATION)) return baseCity;
  return baseCity === "" ? RELOCATION : `${baseCity} · ${RELOCATION}`;
}
