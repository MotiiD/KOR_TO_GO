export const TARGET_SCORE = 80;
export const MAX_ROUNDS = 5;
export const COST_CAP_USD = 0.1;
export const RETRIES = 2;
export const CALL_TIMEOUT_MS = 60_000;
export const KEEPALIVE_INTERVAL_MS = 20_000;
export const MIN_DESCRIPTION_CHARS = 200;
export const MAX_SUGGESTIONS = 8;
export const MAX_MISSING = 5;
// The most `npm run live -- --all` may spend over all the job fixtures; a job that could pass it is skipped.
export const LIVE_ALL_CAP_USD = 0.25;

export const CLOSE_SCORE = 60;

export const DEFAULT_TAILOR_MODEL = "google/gemini-3.5-flash-lite";
export const DEFAULT_SCORER_MODEL = "google/gemini-3.1-flash-lite";

export const OUTPUT_FORMATS = ["docx", "pdf"] as const;
export const DEFAULT_OUTPUT_FORMAT = "docx";

export const TAILOR_TEMPERATURE = 0.4;
export const SCORER_TEMPERATURE = 0;
export const TAILOR_MAX_TOKENS = 4000;
export const SCORER_MAX_TOKENS = 2000;

// A4 in points, the same size as pdf-lib's PageSizes.A4. Switch to [612, 792] for US Letter.
export const PDF_PAGE_SIZE: [number, number] = [595.28, 841.89];

export const SAME_MODELS_MESSAGE = "The tailor and the scorer must be different models";

export const DEBUG_LOG_MAX = 50;
export const DEBUG_REPLY_CHARS = 3000;

// The lowest effort every reasoning model accepts ("none" is rejected by models that must reason). Reasoning tokens cost time.
export const REASONING_EFFORT = "minimal";

// How long a content script waits for a single-page app to draw the job before it answers.
export const READ_WAIT_MS = 4000;
export const READ_DEBOUNCE_MS = 150;

// Every https site: where the optional permission is asked for.
export const ALL_SITES_ORIGINS = ["https://*/*"];

// A resume is a page or two; more than this is the wrong file, and cutting it would lose text silently.
export const IMPORT_MAX_CHARS = 30_000;
export const IMPORT_MAX_TOKENS = 6000;
export const IMPORT_TEMPERATURE = 0;
