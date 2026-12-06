import { TAILOR_MAX_TOKENS, TAILOR_TEMPERATURE } from "./config";
import { jobToText } from "./jobText";
import { chatJson, type ChatOptions, type ChatResult } from "./llm/openrouter";
import {
  TailorReplySchema,
  type JobPosting,
  type Profile,
  type Resume,
  type TailorReply,
} from "./model";
import tailorPrompt from "./prompts/tailor.txt?raw";

export interface TailorInput {
  job: JobPosting;
  base: Resume;
  profile: Profile;
  // From round 2 on: the last version after the guard, and what the scorer suggested for it.
  previous: Resume | null;
  suggestions: string[];
}

function userMessage(input: TailorInput): string {
  const { job, base, profile, previous, suggestions } = input;
  const parts = [
    `# Job\n${jobToText(job)}`,
    `# Resume to tailor\n${JSON.stringify(base, null, 2)}`,
    `# Where the candidate is\nCurrent city: ${base.city}\nWilling to work in: ${profile.willingCities.join(", ") || "no other city"}\nOpen to relocation: ${profile.openToRelocation ? "yes" : "no"}`,
  ];
  if (previous) {
    parts.push(
      `# Your last version\n${JSON.stringify(previous, null, 2)}`,
      `# The screener's suggestions for it\n${suggestions.map((s) => `- ${s}`).join("\n") || "- none"}`,
    );
  }
  return parts.join("\n\n");
}

export function tailor(
  input: TailorInput,
  model: string,
  opts: ChatOptions,
): Promise<ChatResult<TailorReply>> {
  return chatJson(
    {
      purpose: "tailor",
      model,
      system: tailorPrompt,
      user: userMessage(input),
      schema: TailorReplySchema,
      temperature: TAILOR_TEMPERATURE,
      maxTokens: TAILOR_MAX_TOKENS,
    },
    opts,
  );
}
