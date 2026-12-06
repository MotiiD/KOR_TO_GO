import { SCORER_MAX_TOKENS, SCORER_TEMPERATURE } from "./config";
import { jobToText } from "./jobText";
import { chatJson, type ChatOptions, type ChatResult } from "./llm/openrouter";
import { ScoreReplySchema, type JobPosting, type Resume, type ScoreReply } from "./model";
import scorerPrompt from "./prompts/scorer.txt?raw";
import { resumeToText } from "./resumeText";

// The scorer sees what a real screener sees: the job and the resume as plain text, nothing else.
export function score(
  job: JobPosting,
  resume: Resume,
  model: string,
  opts: ChatOptions,
): Promise<ChatResult<ScoreReply>> {
  const user = `# Job\n${jobToText(job)}\n\n# Resume\n${resumeToText(resume)}`;
  return chatJson(
    {
      purpose: "scorer",
      model,
      system: scorerPrompt,
      user,
      schema: ScoreReplySchema,
      temperature: SCORER_TEMPERATURE,
      maxTokens: SCORER_MAX_TOKENS,
    },
    opts,
  );
}
