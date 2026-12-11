// Looks: one entity in three states (docs/look-states-brief.md) and the rack the look prompt edits
// (docs/look-prompt-brief.md). Pure, shared by the API, the workers and both clients.

import { dayMonth, lookDateName, weekdayLong } from '../calendar';

export * from './adjust';
export * from './capture';
export * from './draft';
export * from './dress';
export * from './images';
export * from './one-of-each';

export const LOOK_STATUSES = ['suggested', 'draft', 'saved'] as const;
export type LookStatus = (typeof LOOK_STATUSES)[number];

export const LOOK_ROLES = ['canvas', 'anchor', 'texture', 'exclamation'] as const;
export type LookRole = (typeof LOOK_ROLES)[number];

// Several drafts wait at once; starting a sixth lets the oldest go (legacy _LK_DRAFT_MAX).
export const MAX_DRAFTS = 5;
// The note under a look's picture is three sentences at most (legacy _lkNoteShort).
export const NOTE_SENTENCES = 3;
// What she types into any prompt (look prompt PRD P4): the same 300 the server takes. The field
// lets her run past it and says so, rather than cutting her words.
export const ASK_MAX_CHARS = 300;
export const ASK_RACK_MAX = 14;
// Her note on Robes' picture of a look (Felix rebuild D21): how it is drawn, never what is worn.
export const PICTURE_NOTE_MAX = 280;

export function noteShort(note: string | null | undefined, n = NOTE_SENTENCES): string {
  const t = String(note ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return '';
  const parts = t.match(/[^.!?]+[.!?]+(?:["'”’)]+)?(?=\s|$)|[^.!?]+$/g) ?? [t];
  return parts
    .slice(0, n)
    .map((x) => x.trim())
    .filter(Boolean)
    .join(' ');
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// "Miu Miu ballet sneakers" → "Ballet sneakers"; never empties a name (legacy _rbNameNoBrand).
export function nameNoBrand(name: string, brand: string | null | undefined): string {
  const n = String(name ?? '').trim();
  const b = String(brand ?? '').trim();
  if (!n || b.length < 2) return n;
  const esc = escapeRe(b);
  let out = n.replace(new RegExp(`^${esc}(?:['’]s)?[\\s\\-–—:·,]+`, 'i'), '');
  out = out.replace(new RegExp(`[\\s,]+(?:by|from|[\\-–—·|])\\s*${esc}$`, 'i'), '');
  out = out.replace(new RegExp(`\\s+${esc}$`, 'i'), '').trim();
  if (out.length < 2) return n;
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// "Camel wool shacket" → "the camel wool shacket", for a sentence (legacy _rbLpThe).
export function theName(name: string): string {
  const s = String(name ?? '').trim();
  if (!s) return s;
  return /^(the|a|an|my|her|his)\s/i.test(s) ? s : `the ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
}

// "around your rust slip dress": the anchor's name without its brand, lower-cased.
export function anchorName(label: string, brand: string | null | undefined): string {
  const nm = nameNoBrand(label, brand);
  return nm ? nm.charAt(0).toLowerCase() + nm.slice(1) : '';
}

// Which piece? (Q6) offers the pieces the prompt can change. The look's anchor — her piece, or
// the wish the draft was started from — is held through every change (Style a piece, Annie
// 24 Nov), so it is never offered.
export function changeableRows<
  T extends { pieceId: string | null; proposal?: { anchor?: boolean } | null },
>(rows: readonly T[], anchorPieceId: string | null | undefined): T[] {
  return rows.filter(
    (r) => !(anchorPieceId && r.pieceId === anchorPieceId) && r.proposal?.anchor !== true,
  );
}

// The facts a saved look states about itself, in the shape the copy line takes:
// its rack, its wears, when it was last worn (the date as the day says it) and the
// piece it was styled around. One reader, so the card and the look page agree.
export function lookFacts(
  look: {
    timesWorn: number;
    lastWornOn: string | null;
    anchor?: { label: string; brand: string | null } | null;
  },
  rows: number,
): { pieces: number; timesWorn: number; lastWorn: string | null; around: string | null } {
  const around = look.anchor ? anchorName(look.anchor.label, look.anchor.brand) : '';
  return {
    pieces: rows,
    timesWorn: look.timesWorn,
    lastWorn: look.timesWorn && look.lastWornOn ? dayMonth(look.lastWornOn) : null,
    around: around || null,
  };
}

// "Wednesday 28 Oct": the first day she has the look pinned on from her today, as the saved
// look's meta line names it (beta's "pinned for …").
export function pinnedFor(pinnedOn: readonly string[], today: string): string | null {
  const next = [...pinnedOn].sort().find((d) => d >= today);
  return next ? lookDateName(next) : null;
}

// ── The rack ────────────────────────────────────────────────────────────
// A look's rows: her pieces (key = the piece id) and the pieces Robes proposes (key = `p-…`).

export interface Proposal {
  key: string;
  name: string;
  category: string;
  color: string;
  brand: string;
  retailerHint: string;
  pricePoint: string;
  role: LookRole | null;
  wishlisted: boolean;
  // The wish it stands for, once it is on her wishlist (plan 2026-11-09 R1).
  wishlistItemId?: string | null;
  // A piece found in her photograph, not filed yet (Capture PRD 1c.6); see `./capture`.
  capture?: CaptureRead | null;
  // The wish the draft was started from: the look's anchor (Style a piece on a wish).
  anchor?: boolean;
  // The shop's own page for the piece (a seeded look's pieces; a piece picked in the Shop).
  url?: string | null;
  // The catalogue's picture of a piece from the Shop, shown from its CDN and never copied.
  picture?: string | null;
}

// Where a piece found in her photograph lives: its read, its crop, and her piece it looks like.
export interface CaptureRead {
  readId: string;
  index: number;
  cropAssetId: string;
  material: string | null;
  suggestedPieceId: string | null;
  // Her next likeliest pieces, in order (`suggestedIds`).
  alsoSuggestedIds?: readonly string[];
}

export interface RackRow {
  key: string;
  // Her piece, or null for a proposal.
  pieceId: string | null;
  name: string;
  // The stored category (slots and the sheet read it); the eyebrow reads the sheet's L1 from
  // categoryL2 when the taxonomy knows it (pieceEyebrow), so the rack and the wardrobe agree.
  category: string;
  categoryL2?: string | null;
  brand: string | null;
  role: LookRole | null;
  proposal: Proposal | null;
  // The found row (its rack key) this row was filed from: matched to her piece, added to her
  // wardrobe or taken as a wish. Filing keeps the picture current (Annie, 26 Nov); the server
  // reads it once, with the write that files it (`rackUpdate`'s `filed`).
  filedFrom?: string;
}

// What a changed row replaced, or that the prompt put it back (dropped at Save).
export interface RowEdit {
  was?: RackRow;
  back?: boolean;
}

export interface RackState {
  rows: RackRow[];
  edits: Record<string, RowEdit>;
  styling: Record<string, string>;
}

const PROPOSAL_KEY = /^p-[a-z0-9]{4,16}$/;
export function isProposalKey(key: string): boolean {
  return PROPOSAL_KEY.test(key);
}
export const PROPOSAL_KEY_PATTERN = PROPOSAL_KEY;

export function newProposalKey(random: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < 8; i += 1) s += Math.floor(random() * 36).toString(36);
  return `p-${s}`;
}

// A piece to find as every look Robes makes stores it: a set from the generator, a seeded drop,
// a stylist's set (plan 2026-12-10, S4). One shape, so the heart, Save look's wishlist filing and
// the save toast treat them alike. A piece from her wishlist is already hers to find; a shop page
// or a catalogue picture is carried only when there is one.
export interface ProposalSource {
  name: string;
  category: string;
  color?: string | null;
  brand?: string | null;
  retailerHint?: string | null;
  pricePoint?: string | null;
  role?: LookRole | null;
  url?: string | null;
  picture?: string | null;
  wishlistItemId?: string | null;
  note?: string | null;
}

export function proposalOf(p: ProposalSource, key: string = newProposalKey()): Proposal {
  return {
    key,
    name: p.name,
    category: p.category,
    color: p.color ?? '',
    brand: p.brand ?? '',
    retailerHint: p.retailerHint ?? '',
    pricePoint: p.pricePoint ?? '',
    role: p.role ?? null,
    wishlisted: Boolean(p.wishlistItemId),
    wishlistItemId: p.wishlistItemId ?? null,
    ...(p.url ? { url: p.url } : {}),
    ...(p.picture ? { picture: p.picture } : {}),
    ...(p.note?.trim() ? { note: p.note.trim() } : {}),
  };
}

// The formula's order (Canvas → Anchor → Texture → Exclamation), stable inside a role.
export function orderRack<T extends { role: LookRole | null }>(rows: readonly T[]): T[] {
  const rank = (r: LookRole | null) => (r ? LOOK_ROLES.indexOf(r) : LOOK_ROLES.length);
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => rank(a.row.role) - rank(b.row.role) || a.i - b.i)
    .map((x) => x.row);
}

// "Swapped in · was …", "Back in · from the prompt" or nothing, per row.
export type RowNote = { kind: 'was'; name: string } | { kind: 'back' } | null;
export function rowNote(state: Pick<RackState, 'edits'>, key: string): RowNote {
  const e = state.edits[key];
  if (e?.was) return { kind: 'was', name: e.was.name };
  if (e?.back) return { kind: 'back' };
  return null;
}

export function changedKeys(state: Pick<RackState, 'edits'>): string[] {
  return Object.entries(state.edits)
    .filter(([, e]) => Boolean(e.was))
    .map(([k]) => k);
}

// An edit from the look prompt, resolved by the server against the rack she sent.
export type AskTarget =
  | {
      pieceId: string;
      name: string;
      category: string;
      categoryL2?: string | null;
      brand: string | null;
    }
  | {
      proposal: Omit<Proposal, 'key' | 'role' | 'wishlisted'> & { wishlisted?: boolean };
    };
export interface AskEdit {
  swaps: { key: string; to: AskTarget }[];
  // Pieces put on the look as new rows; nothing is taken off for them.
  adds?: AskTarget[];
  back: string[];
  styled: { key: string; note: string }[];
  // True when "back" names nothing: every changed row goes back.
  backAll?: boolean;
}

// A swap by her own hand leaves no trace on the card (Annie, 1 Dec: "if it's swapped, it's
// swapped"): the rack after it keeps only the change records it had before, less the swapped
// row's, whatever key the swap filed its own under (the piece swapped in names the row).
export function withoutTrace(before: RackState, after: RackState, key: string): RackState {
  const edits = Object.fromEntries(
    Object.entries(after.edits).filter(([k]) => k !== key && k in before.edits),
  );
  return { ...after, edits };
}

// Lands one answer on the rack (legacy _lkLpApplyComposer): a swap replaces the row in place and
// remembers what it was; a put-back restores it; a styling note is kept per row.
export function applyAsk(
  state: RackState,
  edit: AskEdit,
  newKey: () => string = () => newProposalKey(),
): RackState {
  const rows = [...state.rows];
  const edits = { ...state.edits };
  const styling = { ...state.styling };

  const backKeys = edit.backAll ? changedKeys(state) : edit.back;
  for (const key of backKeys) {
    const was = edits[key]?.was;
    const at = rows.findIndex((r) => r.key === key);
    if (!was || at < 0) continue;
    if (rows.some((r, i) => i !== at && r.key === was.key)) continue;
    rows[at] = was;
    delete edits[key];
    if (key !== was.key) delete styling[key];
    edits[was.key] = { back: true };
  }

  for (const swap of edit.swaps) {
    const at = rows.findIndex((r) => r.key === swap.key);
    const cur = rows[at];
    if (!cur) continue;
    let next: RackRow;
    if ('pieceId' in swap.to) {
      const to = swap.to;
      if (rows.some((r) => r.pieceId === to.pieceId)) continue;
      next = {
        key: to.pieceId,
        pieceId: to.pieceId,
        name: to.name,
        category: to.category,
        categoryL2: to.categoryL2 ?? null,
        brand: to.brand,
        role: cur.role,
        proposal: null,
      };
    } else {
      const key = newKey();
      const p = swap.to.proposal;
      next = {
        key,
        pieceId: null,
        name: p.name,
        category: p.category,
        brand: p.brand || null,
        role: cur.role,
        proposal: {
          ...p,
          key,
          role: cur.role,
          wishlisted: p.wishlisted ?? false,
          wishlistItemId: p.wishlistItemId ?? null,
        },
      };
    }
    // The first change on a row remembers the original; a second keeps it.
    const original = edits[cur.key]?.was ?? cur;
    delete edits[cur.key];
    if (cur.key !== next.key) delete styling[cur.key];
    rows[at] = next;
    if (original.key === next.key) delete edits[next.key];
    else edits[next.key] = { was: original };
  }

  // An add is a new row at the foot of the rack; a piece already on the look is not added twice.
  for (const to of edit.adds ?? []) {
    if ('pieceId' in to) {
      if (rows.some((r) => r.pieceId === to.pieceId)) continue;
      rows.push({
        key: to.pieceId,
        pieceId: to.pieceId,
        name: to.name,
        category: to.category,
        categoryL2: to.categoryL2 ?? null,
        brand: to.brand,
        role: null,
        proposal: null,
      });
      continue;
    }
    const p = to.proposal;
    const named = p.name.trim().toLowerCase();
    if (rows.some((r) => r.pieceId === null && r.name.trim().toLowerCase() === named)) continue;
    const key = newKey();
    rows.push({
      key,
      pieceId: null,
      name: p.name,
      category: p.category,
      brand: p.brand || null,
      role: null,
      proposal: {
        ...p,
        key,
        role: null,
        wishlisted: p.wishlisted ?? false,
        wishlistItemId: p.wishlistItemId ?? null,
      },
    });
  }

  for (const s of edit.styled) {
    if (rows.some((r) => r.key === s.key) && s.note.trim()) styling[s.key] = s.note.trim();
  }
  return { rows, edits, styling };
}

// Order-free signature of what a look shows: a frame or a render is for exactly this rack.
export function rackSignature(state: Pick<RackState, 'rows' | 'styling'>): string {
  return state.rows
    .map((r) => {
      const id = r.pieceId ?? `${r.name}|${r.brand ?? ''}`;
      const st = state.styling[r.key];
      return st ? `${id}~${st}` : id;
    })
    .sort()
    .join(';');
}

// ── Days, for a look's ask ──────────────────────────────────────────────────

const DAY_MS = 86_400_000;
const isoMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export function addDays(iso: string, n: number): string {
  return new Date(isoMs(iso) + n * DAY_MS).toISOString().slice(0, 10);
}
export function weekdayOf(iso: string): number {
  return new Date(isoMs(iso)).getUTCDay();
}
export function daysBetween(from: string, to: string): number {
  return Math.round((isoMs(to) - isoMs(from)) / DAY_MS);
}

// A date worth carrying: a real ISO day, today or later.
export function askDate(iso: string | null | undefined, today: string): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(isoMs(iso))) return null;
  return iso >= today ? iso : null;
}

// How a day reads in a sentence: "today", "tomorrow", "on Friday", "next Friday", or a date.
export type AskWhen =
  | { kind: 'today' }
  | { kind: 'tomorrow' }
  | { kind: 'weekday'; weekday: number }
  | { kind: 'next'; weekday: number }
  | { kind: 'date'; iso: string };
export function askWhen(iso: string, today: string): AskWhen {
  const off = daysBetween(today, iso);
  if (off <= 0) return { kind: 'today' };
  if (off === 1) return { kind: 'tomorrow' };
  if (off <= 6) return { kind: 'weekday', weekday: weekdayOf(iso) };
  if (off <= 13) return { kind: 'next', weekday: weekdayOf(iso) };
  return { kind: 'date', iso };
}

// The weather word a dated ask is styled for (legacy _rbAskWeatherLine), from WMO codes.
export type ForecastWord = 'snowing' | 'raining' | 'hot' | 'cold' | 'sunny' | 'cool' | 'mild';
export function forecastWord(wx: { code: number | null; tmax: number | null }): ForecastWord {
  const c = Number(wx.code);
  const tmax = wx.tmax;
  const has = typeof tmax === 'number' && Number.isFinite(tmax);
  if ([71, 73, 75, 77, 85, 86].includes(c)) return 'snowing';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95) return 'raining';
  if (has && tmax >= 25) return 'hot';
  if (has && tmax <= 10) return 'cold';
  if (c === 0 || c === 1) return 'sunny';
  if (has && tmax <= 15) return 'cool';
  return 'mild';
}

// ── Keep or pass (legacy F14 deck) ──────────────────────────────────────────
// The looks join in landing order; `at` is the top card. A pass can be undone; nothing re-sorts.
export interface DeckState {
  order: string[];
  at: number;
  kept: string[];
  passed: string[];
}

export const emptyDeck = (): DeckState => ({ order: [], at: 0, kept: [], passed: [] });

export type DeckAction =
  | { type: 'land'; ids: readonly string[] }
  | { type: 'keep'; id: string }
  | { type: 'pass'; id: string }
  | { type: 'undo'; id: string };

export function deckReduce(state: DeckState, action: DeckAction): DeckState {
  switch (action.type) {
    case 'land': {
      const fresh = action.ids.filter((id) => !state.order.includes(id));
      return fresh.length ? { ...state, order: [...state.order, ...fresh] } : state;
    }
    case 'keep':
    case 'pass': {
      if (state.order[state.at] !== action.id) return state;
      const list = action.type === 'keep' ? 'kept' : 'passed';
      return { ...state, at: state.at + 1, [list]: [...state[list], action.id] };
    }
    case 'undo': {
      if (!state.passed.includes(action.id)) return state;
      const order = state.order.filter((id) => id !== action.id);
      const at = Math.max(0, state.at - 1);
      order.splice(at, 0, action.id);
      return { ...state, order, at, passed: state.passed.filter((id) => id !== action.id) };
    }
  }
}

export function deckTop(state: DeckState): string | null {
  return state.order[state.at] ?? null;
}

// ── Robes' frame ────────────────────────────────────────────────────────────
// Which rack a frame shows (her pieces, the proposals, how each is worn), order-free: a frame is
// re-drawn only when this changes. FNV-1a, so it runs the same on the server and in the apps.
// Her picture note (D21) is part of what the frame shows; without one the key is as it always was,
// so frames drawn before the note stay current.
function fnv(s: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}

export function frameKey(
  pieceIds: readonly string[],
  proposals: readonly { name: string; brand?: string | null; key?: string }[],
  styling: Readonly<Record<string, string>>,
  pictureNote?: string | null,
): string {
  // How a proposed piece is worn is keyed by its proposal key, and counts as for her own pieces:
  // "worn open over the hoodie" on a proposed coat used to leave the key as it was, so no redraw
  // started (testing, 19 Nov). With no note a proposal reads as before, so drawn frames stand.
  const parts = [
    ...pieceIds.map((id) => `${id}~${styling[id] ?? ''}`),
    ...proposals.map((p) => {
      const worn = p.key ? styling[p.key]?.trim() : '';
      return `${p.name}|${p.brand ?? ''}${worn ? `~${worn}` : ''}`;
    }),
  ].sort();
  const note = pictureNote?.trim();
  const s = parts.join(';') + (note ? `\u0000note:${note}` : '');
  return `${fnv(s, 0x811c9dc5)}${fnv(s, 0x01000193)}`;
}

// "started Tuesday" on a draft tile: today, a weekday this week, else the date.
export function startedLabel(createdAt: string, today: string, timeZone?: string): string {
  const day = new Intl.DateTimeFormat('en-CA', timeZone ? { timeZone } : {}).format(
    new Date(createdAt),
  );
  const off = daysBetween(day, today);
  if (off <= 0) return 'today';
  if (off < 7) return weekdayLong(day);
  return dayMonth(day);
}

// The Saved tab's sort, in beta's menu order (legacy __lkSortMenu, F12 · 2): last worn first (the
// standing sort), newest, then by name. Sort and Filter show from four looks — hidden below, never
// inert.
export const SORTS = ['lastWorn', 'newest', 'name'] as const;
export type LookSort = (typeof SORTS)[number];
export const SORT_FROM = 4;
export function sortLooks<T extends { name: string; createdAt: string; lastWornOn: string | null }>(
  looks: readonly T[],
  by: LookSort,
): T[] {
  const list = [...looks];
  if (by === 'name') return list.sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  if (by === 'lastWorn') {
    return list.sort(
      (a, b) =>
        (b.lastWornOn ?? '').localeCompare(a.lastWornOn ?? '') ||
        b.createdAt.localeCompare(a.createdAt),
    );
  }
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// The Add-a-look picker's order (legacy _mvPkPaint): "Last worn ↓" leads with the look she wore
// most recently and leaves the never-worn at the end; "First worn ↑" turns it round, so the
// never-worn lead. Ties fall to the name.
export function pickerOrder<T extends { name: string; lastWornOn: string | null }>(
  looks: readonly T[],
  lastWornFirst: boolean,
): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'en-GB');
  const worn = (l: T) => l.lastWornOn ?? '';
  const list = [...looks].sort((a, b) =>
    lastWornFirst
      ? worn(b).localeCompare(worn(a)) || byName(a, b)
      : worn(a).localeCompare(worn(b)) || byName(a, b),
  );
  return list;
}

// The picker's search: a look matches by its own name or any piece's label or brand.
export function lookMatches(
  look: {
    name: string;
    pieces: readonly { piece: { label: string; brand?: string | null } }[];
  },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (look.name.toLowerCase().includes(q)) return true;
  return look.pieces.some(
    ({ piece }) =>
      piece.label.toLowerCase().includes(q) || (piece.brand ?? '').toLowerCase().includes(q),
  );
}

// Where a new look's pieces come from. The prompt's Wardrobe and Shop toggles answer it (look
// prompt PRD S5, `sourceBalance`): Wardrobe alone is `owned`, both is `mix` (her pieces first, her
// wishlist and new pieces where the look needs them), Shop alone is `new`. `balanceNote` stays on
// the contracts for the sets that hold one.
export const BALANCES = ['owned', 'mix', 'new'] as const;
export type Balance = (typeof BALANCES)[number];
export const BALANCE_NOTE_MAX = 160;

// The toggle's rest: off once she has a wardrobe to style from, on when there is nothing else.
export function defaultBalance(ownedPieces: number): Balance {
  return ownedPieces > 0 ? 'owned' : 'mix';
}

// The prompt's two sources (look prompt PRD S1–S6): Wardrobe and Shop, each a toggle she can see.
export interface Sources {
  wardrobe: boolean;
  shop: boolean;
}
export type Source = keyof Sources;

// At rest (S2, S3): her wardrobe alone once she owns a piece; Shop alone while she owns none.
export function defaultSources(ownedPieces: number): Sources {
  return ownedPieces > 0 ? { wardrobe: true, shop: false } : { wardrobe: false, shop: true };
}

// The sources a piece's own box opens with (Style a piece, 24 Nov): a piece she owns, her
// wardrobe and the shop; a wish she is thinking of buying, her wardrobe alone, so she sees it with
// what she has (the shop while she owns nothing).
export function styleSources(wish: boolean, ownedPieces: number): Sources {
  return wish ? defaultSources(ownedPieces) : { wardrobe: true, shop: true };
}

// A tap on one toggle (S3, S4). One source is always on: turning off the only one turns the other
// on. An empty wardrobe cannot be turned on, so Shop stays on beside it.
export function toggleSource(sources: Sources, which: Source, ownedPieces: number): Sources {
  if (ownedPieces <= 0) return { wardrobe: false, shop: true };
  const next = { ...sources, [which]: !sources[which] };
  if (next.wardrobe || next.shop) return next;
  return which === 'wardrobe' ? { wardrobe: false, shop: true } : { wardrobe: true, shop: false };
}

// What the sources ask of Robes (S5): her wardrobe alone, both, or new pieces only.
export function sourceBalance(sources: Sources): Balance {
  if (sources.wardrobe) return sources.shop ? 'mix' : 'owned';
  return 'new';
}

// A proposal's price point ("€120", "£85", "$200") as a wish's price and currency; words that
// carry no number file no price.
export function priceFromPoint(point: string): { price: number; currency: string } | null {
  const m = /([€£$])\s*(\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)\s*(EUR|GBP|USD)/i.exec(point);
  if (!m) return null;
  const raw = (m[2] ?? m[3] ?? '').replace(',', '.');
  const price = Number(raw);
  if (!(price > 0)) return null;
  const sign = m[1] ?? m[4]?.toUpperCase() ?? '€';
  const currency =
    sign === '£' || sign === 'GBP' ? 'GBP' : sign === '$' || sign === 'USD' ? 'USD' : 'EUR';
  return { price, currency };
}

// What a wear held that the look no longer does, and what the look holds that she did not wear
// that day. A wear is immutable, so the record keeps saying what was on the body; the names come
// from each side's own record, and a piece with no name left is counted by `differs` alone.
export function wearDiff(
  worn: { id: string; label: string | null }[],
  now: { id: string }[],
  labelOf: (id: string) => string | null = () => null,
): { differs: boolean; instead: string[]; without: string[] } {
  const wornIds = new Set(worn.map((p) => p.id));
  const nowIds = new Set(now.map((p) => p.id));
  const instead = worn.filter((p) => !nowIds.has(p.id));
  const without = now.filter((p) => !wornIds.has(p.id));
  return {
    differs: instead.length > 0 || without.length > 0,
    instead: instead.map((p) => p.label).filter((l): l is string => !!l),
    without: without.map((p) => labelOf(p.id)).filter((l): l is string => !!l),
  };
}

// The serif italic line under a look's picture (Look redline 27 Oct): Robes' note when it wrote
// one, else the pieces named in the order they hang ("Camel coat, straight jeans and loafers").
export function lookLine(look: {
  note: string | null;
  pieces: readonly { piece: { label: string } }[];
}): string {
  const note = noteShort(look.note);
  if (note) return note;
  const names = look.pieces.map((p) => p.piece.label.trim()).filter(Boolean);
  if (names.length < 2) return names[0] ?? '';
  // Printed as she filed them, never re-cased: a brand reads wrong lower-cased.
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

// The Lookbook's search stands only once there is enough to search (Annie, 16 Nov): 50 saved
// looks or more, or while words are already in it, so a search can always be cleared.
export const LOOKBOOK_SEARCH_FROM = 50;
export function showLookbookSearch(savedCount: number, query: string): boolean {
  return savedCount >= LOOKBOOK_SEARCH_FROM || query.trim() !== '';
}

// The Lookbook tabs' counts (design "Suggested looks", 23 Nov): a tab shows its count once it
// holds a look, and the tab in view always does, so the last suggestion gone reads Suggested 0.
// A count still loading shows nothing.
export function lookbookCounts(
  tab: 'saved' | 'suggested',
  saved: number | undefined,
  suggested: number | undefined,
): { saved?: number; suggested?: number } {
  const show = (which: 'saved' | 'suggested', n: number | undefined) =>
    n !== undefined && (n > 0 || which === tab) ? { [which]: n } : {};
  return { ...show('saved', saved), ...show('suggested', suggested) };
}
export * from './name';
