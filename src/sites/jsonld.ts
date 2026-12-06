import { z } from "zod";
import type { Probe } from "../model";
import { htmlStringToText } from "./text";
import type { RawJob } from "./types";

const AddressSchema = z.union([
  z.string(),
  z.looseObject({
    addressLocality: z.string().nullish(),
    addressRegion: z.string().nullish(),
    addressCountry: z.union([z.string(), z.looseObject({ name: z.string() })]).nullish(),
  }),
]);

const PlaceSchema = z.looseObject({ address: AddressSchema.optional() });

const JobPostingLdSchema = z.looseObject({
  title: z.string(),
  description: z.string(),
  hiringOrganization: z.union([z.string(), z.looseObject({ name: z.string() })]).optional(),
  jobLocation: z.union([PlaceSchema, z.array(PlaceSchema)]).optional(),
  jobLocationType: z.string().optional(),
});

function hasJobPostingType(node: unknown): boolean {
  if (typeof node !== "object" || node === null || !("@type" in node)) return false;
  const type = node["@type"];
  return type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"));
}

function flatten(json: unknown): unknown[] {
  if (Array.isArray(json)) return json.flatMap(flatten);
  if (typeof json === "object" && json !== null && "@graph" in json) {
    return [json, ...flatten(json["@graph"])];
  }
  return [json];
}

function addressText(address: z.infer<typeof AddressSchema> | undefined): string {
  if (address === undefined) return "";
  if (typeof address === "string") return address;
  const country =
    typeof address.addressCountry === "object"
      ? address.addressCountry?.name
      : address.addressCountry;
  return [address.addressLocality, address.addressRegion, country]
    .filter((part): part is string => typeof part === "string" && part !== "")
    .join(", ");
}

// The structured data job sites publish for search engines. Returns the first JobPosting found.
export function readJobPostingJsonLd(doc: Document): RawJob | null {
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let json: unknown;
    try {
      json = JSON.parse(script.textContent);
    } catch {
      continue;
    }
    for (const node of flatten(json).filter(hasJobPostingType)) {
      const parsed = JobPostingLdSchema.safeParse(node);
      if (!parsed.success) continue;
      const { title, description, hiringOrganization, jobLocation, jobLocationType } = parsed.data;
      const places = Array.isArray(jobLocation) ? jobLocation : jobLocation ? [jobLocation] : [];
      const location =
        places.map((place) => addressText(place.address)).find((text) => text !== "") ??
        (jobLocationType === "TELECOMMUTE" ? "Remote" : "");
      return {
        title: title.trim(),
        company:
          typeof hiringOrganization === "string"
            ? hiringOrganization.trim()
            : (hiringOrganization?.name.trim() ?? ""),
        location,
        description: htmlStringToText(description, doc),
      };
    }
  }
  return null;
}

export function jsonLdProbe(job: RawJob | null): Probe {
  return { name: "json-ld JobPosting", found: job ? 1 : 0, chars: job?.description.length ?? 0 };
}
