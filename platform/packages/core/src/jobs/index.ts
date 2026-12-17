// Job vocabulary shared by the API, workers and clients; mirrors app.generation_jobs checks.
export const JOB_KINDS = [
  'fake',
  'key_piece',
  'daily',
  'travel',
  'travel_looks',
  'look_render',
  'avatar_cell',
  'wardrobe_analyse',
  'stylenotes_analyse',
  'receipt_read',
  'alternates',
  'lookbuild_note',
  'link_import',
  'cutout',
  'style_brief',
  'wardrobe_pieces',
  'look_ask',
] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const JOB_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'partial',
  'failed',
  'cancelled',
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const TERMINAL_JOB_STATUSES = ['succeeded', 'partial', 'failed', 'cancelled'] as const;
export type TerminalJobStatus = (typeof TERMINAL_JOB_STATUSES)[number];

export function isTerminalJobStatus(status: JobStatus): status is TerminalJobStatus {
  return (TERMINAL_JOB_STATUSES as readonly string[]).includes(status);
}

export const JOB_STAGES = ['queued', 'text', 'images', 'done'] as const;
export type JobStage = (typeof JOB_STAGES)[number];

// A link import the shop itself refused (401, 403, 429): the link is fine, so "Fix it" would
// mislead her. Not a timeout, which can be our end as much as theirs.
const SHOP_REFUSALS = new Set(['fetch_status_401', 'fetch_status_403', 'fetch_status_429']);
export function isShopRefusal(error: string | null | undefined): boolean {
  return !!error && SHOP_REFUSALS.has(error);
}

// How long a link import may spin with no answer before the page stops it and offers a
// screenshot (link import handoff, 16 Dec 2026). A job that lands later still files as usual.
export const LINK_IMPORT_LIMIT_MS = 20_000;
