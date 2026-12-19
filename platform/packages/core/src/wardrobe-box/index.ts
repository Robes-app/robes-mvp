// The wardrobe box (PRD "Your wardrobe box and adding pieces from Home", 14 Dec 2026; design canvas
// iteration 3; on the Wardrobe since 16 Dec): her Owned count, the next stage, one line and a four-stage tracker that runs
// to 50 pieces, where Liberty styles three looks. The count is live: deleting pieces can move the
// box back a stage (Annie, 14 Dec: no stored stage). Every rule lives here so web and native agree.

export const WARDROBE_STAGES = ['look', 'capsule', 'occasions', 'liberty'] as const;
export type WardrobeStage = (typeof WARDROBE_STAGES)[number];
export const STAGE_AT: Record<WardrobeStage, number> = {
  look: 5,
  capsule: 15,
  occasions: 30,
  liberty: 50,
};
export const LIBERTY_AT = STAGE_AT.liberty;
// The line counts down once she is this close to the next stage.
export const COUNTDOWN_FROM = 3;
// Between these counts the line is a rotating prompt, one per Wardrobe visit (PRD "Rotating prompts").
export const PROMPTS_FROM = 16;
export const PROMPT_COUNT = 7;

// The server's read of the stylist's looks (`wardrobe.box`): none sent yet, sent and still waiting
// as suggestions, or all of them saved or deleted (the box retires).
export const LIBERTY_STATES = ['styling', 'ready', 'done'] as const;
export type LibertyState = (typeof LIBERTY_STATES)[number];

export function libertyState(sent: number, waiting: number): LibertyState {
  if (sent === 0) return 'styling';
  return waiting > 0 ? 'ready' : 'done';
}

export type BoxLine =
  | {
      kind: 'stage';
      stage: Exclude<WardrobeStage, 'liberty'>;
      remaining: number | null;
      start: boolean;
    }
  | { kind: 'prompt'; index: number }
  | { kind: 'styling' }
  | { kind: 'ready' };

export type BoxPhase = 'progress' | 'styling' | 'ready';

export interface BoxView {
  phase: BoxPhase;
  // The counter: her pieces over the next stage ("6 / 15"), 50 / 50 at the end.
  count: number;
  goal: number;
  // The stage she is working towards (Liberty once past 30, and at the end).
  current: WardrobeStage;
  // Each segment's fill, 0 to 1: done stages full, the current in proportion, later ones empty.
  fills: readonly [number, number, number, number];
  line: BoxLine;
}

function stageFor(pieces: number): WardrobeStage {
  return WARDROBE_STAGES.find((s) => pieces < STAGE_AT[s]) ?? 'liberty';
}

function fillsFor(pieces: number): BoxView['fills'] {
  let prev = 0;
  const fills = WARDROBE_STAGES.map((s) => {
    const at = STAGE_AT[s];
    const f = Math.min(1, Math.max(0, (pieces - prev) / (at - prev)));
    prev = at;
    return f;
  });
  return [fills[0] ?? 0, fills[1] ?? 0, fills[2] ?? 0, fills[3] ?? 0];
}

// The box for her count; null once it has retired (every look Liberty sent is saved or deleted).
// `visit` turns the rotating prompt: one per Wardrobe visit.
export function wardrobeBox(pieces: number, liberty: LibertyState, visit = 0): BoxView | null {
  const n = Math.max(0, Math.floor(pieces));
  if (n >= LIBERTY_AT) {
    if (liberty === 'done') return null;
    return {
      phase: liberty,
      count: LIBERTY_AT,
      goal: LIBERTY_AT,
      current: 'liberty',
      fills: [1, 1, 1, 1],
      line: { kind: liberty },
    };
  }
  const current = stageFor(n);
  const goal = STAGE_AT[current];
  const left = goal - n;
  return {
    phase: 'progress',
    count: n,
    goal,
    current,
    fills: fillsFor(n),
    line: lineFor(n, current, left, visit),
  };
}

function lineFor(n: number, current: WardrobeStage, left: number, visit: number): BoxLine {
  if (n >= PROMPTS_FROM) {
    const i = ((visit % PROMPT_COUNT) + PROMPT_COUNT) % PROMPT_COUNT;
    return { kind: 'prompt', index: i };
  }
  // Below PROMPTS_FROM she is always short of Occasions, never of Liberty.
  const stage = current === 'liberty' ? 'occasions' : current;
  const countdown = left <= COUNTDOWN_FROM ? left : null;
  // 0–1 piece is the start: "Build your first look." alone.
  return { kind: 'stage', stage, remaining: countdown, start: n <= 1 };
}

// A stage is newly reached when her count crosses its mark between two reads of the box.
export function stageReached(before: number, after: number): WardrobeStage | null {
  for (const s of [...WARDROBE_STAGES].reverse()) {
    if (before < STAGE_AT[s] && after >= STAGE_AT[s]) return s;
  }
  return null;
}
