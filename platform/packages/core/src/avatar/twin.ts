// Her digital twin (legacy 2026-10-20): the face from one close-up, the line from the facts and
// three sliders. These are the numbers both clients draw the figure from and the server keys and
// describes the twin from; the words live in the prompt module.

import { BUST_CUPS, cupOf } from '../style-dna/measures';
import { DEFAULT_HAIR, DEFAULT_SKIN, HAIR_SWATCHES, nearestIndex, SKIN_SWATCHES } from './index';

// Bumping this redraws every twin: the key carries it.
export const TWIN_STYLE = 'v1';

export { BUST_CUPS, type BustCup } from '../style-dna/measures';

// An unfilled model is a woman, size 10, 35; an age band resolves to its youngest year.
export const TWIN_DEFAULTS = { sizeUk: 10, age: 35, heightCm: 165 } as const;
const AGE_YEARS: Record<string, number> = {
  under_25: 22,
  '25_34': 25,
  '35_44': 35,
  '45_54': 45,
  '55_64': 55,
  '65_plus': 65,
};
export const twinAge = (band: string | null | undefined): number =>
  (band && AGE_YEARS[band]) || TWIN_DEFAULTS.age;

export const TWIN_SCALES = ['shoulders', 'bust', 'hips', 'waist'] as const;
export type TwinScale = (typeof TWIN_SCALES)[number];
// The three a person adjusts by hand: hers end at the hips, his at the waist (design "The facts —
// redesign", 24 Nov). 'unspecified' and non-binary take hers, as the catalog does.
export const scalesFor = (gender: string | null | undefined): readonly TwinScale[] =>
  gender === 'man' ? ['shoulders', 'bust', 'waist'] : ['shoulders', 'bust', 'hips'];
export type Stop = -2 | -1 | 0 | 1 | 2;
export const STOPS: readonly Stop[] = [-2, -1, 0, 1, 2];
// null on a scale is "from your facts".
export type TwinAdj = Record<TwinScale, Stop | null>;
export const NO_ADJ: TwinAdj = { shoulders: null, bust: null, hips: null, waist: null };

export interface TwinFacts {
  heightCm: number | null;
  sizeUk: number | null;
  bustBand: number | null;
  bustCup: string | null;
  bustCm: number | null;
  waistCm: number | null;
  ageBand: string | null;
}

const isStop = (v: unknown): v is Stop => Number.isInteger(v) && Math.abs(v as number) <= 2;

// Stored sliders read defensively: anything but a stop is "from your facts". Given who the model
// is, a scale they are not offered reads as unset (a man's hips set before his waist scale).
export function readAdj(v: unknown, gender?: string | null): TwinAdj {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const adj: TwinAdj = {
    shoulders: isStop(o.shoulders) ? o.shoulders : null,
    bust: isStop(o.bust) ? o.bust : null,
    hips: isStop(o.hips) ? o.hips : null,
    waist: isStop(o.waist) ? o.waist : null,
  };
  return gender === undefined ? adj : onlyScales(adj, gender);
}

function onlyScales(adj: TwinAdj, gender: string | null): TwinAdj {
  const keep = scalesFor(gender);
  return Object.fromEntries(
    TWIN_SCALES.map((k) => [k, keep.includes(k) ? adj[k] : null]),
  ) as TwinAdj;
}

// A legacy full-length read seeds the sliders once, so nobody's line regresses when the
// full-length ask goes; after that the sliders are hers.
const LEGACY_SEED: Record<string, Partial<TwinAdj>> = {
  Hourglass: { bust: 1 },
  Pear: { hips: 1 },
  Rectangle: {},
  'Inverted Triangle': { shoulders: 1, hips: -1 },
  Apple: { bust: 1 },
};
export function adjFor(
  stored: unknown,
  bodyType: string | null | undefined,
  gender: string | null = null,
): TwinAdj {
  return onlyScales(storedScales(stored, bodyType), gender);
}

// Every scale on file, the ones this gender is not offered included (her hips while he is a man):
// a switch of gender hides a scale, and a slider moved or Reset never wipes it (25 Nov).
export function storedScales(stored: unknown, bodyType: string | null | undefined): TwinAdj {
  if (stored !== undefined && stored !== null) return readAdj(stored);
  return { ...NO_ADJ, ...(bodyType ? (LEGACY_SEED[bodyType] ?? {}) : {}) };
}

// Reset on Body shape: the scales this gender is offered go back to the facts; the others stay.
export function resetScales(stored: TwinAdj, gender: string | null): TwinAdj {
  const shown = scalesFor(gender);
  return Object.fromEntries(
    TWIN_SCALES.map((k) => [k, shown.includes(k) ? null : stored[k]]),
  ) as TwinAdj;
}

export function bustCmOf(f: Pick<TwinFacts, 'bustBand' | 'bustCup' | 'bustCm'>): number | null {
  if (f.bustCm) return f.bustCm;
  const c = cupOf(f.bustCup);
  const cup = c ? BUST_CUPS.indexOf(c) : -1;
  if (f.bustBand && cup >= 0) return Math.round(f.bustBand * 2.54 + (cup + 0.5) * 2.54);
  return null;
}

// Her bust as her cup says it, the cup being measured against her band already: AA very small,
// A small, B–C nothing said, D–DD full, E and up very full. Null without a cup.
export function cupStop(cup: string | null): Stop | null {
  const c = cupOf(cup);
  if (!c) return null;
  const i = BUST_CUPS.indexOf(c);
  return i === 0 ? -2 : i === 1 ? -1 : i <= 3 ? 0 : i <= 5 ? 1 : 2;
}

// The sliders as they stand: hers where set, else seeded from the facts; the rest at "as she is".
// The bust seeds from her cup (Rachel, 18 Dec: a 34A at UK 8 was drawn with "a full bust", because
// the seed was the bust−waist difference, which says how defined her waist is, and the waist line
// already says that). Only a tape with no cup still seeds from the difference, the design's rule.
export function effectiveStops(facts: TwinFacts, adj: TwinAdj) {
  const b = bustCmOf(facts);
  const waistDiff = b && facts.waistCm ? b - facts.waistCm : null;
  const seed: Stop =
    cupStop(facts.bustCup) ??
    (waistDiff === null ? 0 : waistDiff < 10 ? -1 : waistDiff < 18 ? 0 : waistDiff < 26 ? 1 : 2);
  return {
    shoulders: adj.shoulders ?? 0,
    bust: adj.bust ?? seed,
    hips: adj.hips ?? 0,
    waist: adj.waist ?? 0,
    seedBust: seed,
    waistDiff,
  };
}

export const isAdjusted = (adj: TwinAdj): boolean => TWIN_SCALES.some((k) => adj[k] !== null);

export interface TwinFigure {
  d: string;
  headY: number;
  headRx: number;
  headRy: number;
  guides: { bust: number; waist: number; hips: number };
  ground: number;
}

// The parametric figure (design 3C, legacy twFig): drawn live from height, size, bust, waist and
// the sliders in a 150 × 250 box — the instant feedback while the photograph is redrawn.
export function twinFigure(facts: TwinFacts, adj: TwinAdj): TwinFigure {
  const e = effectiveStops(facts, adj);
  const sf = 1 + ((facts.sizeUk ?? TWIN_DEFAULTS.sizeUk) - 10) * 0.035;
  const H = Math.min(236, (214 * (facts.heightCm ?? TWIN_DEFAULTS.heightCm)) / 165);
  const top = 246 - H;
  const u = H / 200;
  const bustCm = bustCmOf(facts);
  const ws = 25 * sf + e.shoulders * 3;
  const wbBase = bustCm ? (24 * bustCm) / 88 : 24 * sf;
  const wb = wbBase + (e.bust - e.seedBust) * 2.6 + (bustCm ? 0 : e.bust * 2.6);
  const ww = (facts.waistCm ? (18 * facts.waistCm) / 70 : 18 * sf) + e.waist * 2.6;
  const wh = 26 * sf + e.hips * 3.2;
  const P = (x: number, y: number): [number, number] => [75 + x, top + y * u];
  const outer = (
    [
      [5, 26],
      [ws - 5, 33],
      [ws, 40],
      [wb, 60],
      [wb - 1.5, 70],
      [ww, 90],
      [wh, 116],
      [wh - 3, 136],
      [10, 168],
      [6, 197],
    ] as const
  ).map(([x, y]) => P(x, y));
  const f1 = (n: number) => n.toFixed(1);
  const f2 = (p: readonly [number, number]) => `${f1(p[0])},${f1(p[1])}`;
  // Catmull-Rom through the points, as cubic Béziers.
  const curve = (pts: [number, number][]) => {
    let d = '';
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i] as [number, number];
      const p2 = pts[i + 1] as [number, number];
      const p0 = pts[i - 1] ?? p1;
      const p3 = pts[i + 2] ?? p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6] as const;
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6] as const;
      d += ` C${f2(c1)} ${f2(c2)} ${f2(p2)}`;
    }
    return d;
  };
  const mirror = (pts: [number, number][]) => pts.map(([x, y]): [number, number] => [150 - x, y]);
  const ankle = P(1.5, 199);
  const crotch = P(0.6, 128);
  const left = mirror(outer).reverse();
  const first = outer[0] as [number, number];
  const leftFirst = left[0] as [number, number];
  const d = `M${f2(first)}${curve(outer)} L${f2(ankle)} L${f2(crotch)} L${f2([150 - ankle[0], ankle[1]])} L${f2(leftFirst)}${curve(left)} Z`;
  return {
    d,
    headY: top + 13 * u,
    headRx: 8.5,
    headRy: 11 * u,
    guides: { bust: top + 60 * u, waist: top + 90 * u, hips: top + 116 * u },
    ground: Math.min(249, top + 201 * u),
  };
}

export interface TwinInputs {
  gender: 'woman' | 'man';
  facts: TwinFacts;
  adj: TwinAdj;
  skin: number;
  hair: number;
  // A hand pick of skin or hair overrides what the photograph shows.
  skinSet: boolean;
  hairSet: boolean;
  closeUpAssetId: string | null;
}

// What the twin is drawn from, as one string the server hashes: same inputs, same key, no redraw.
// Drawn from her close-up, the photograph carries her skin and hair (the prompt names them only
// where she picked one by hand), so the colouring read from that photo is not part of the key:
// her twin starts drawing while the colouring is still being read, and the read never redraws it.
export function twinKeyMaterial(i: TwinInputs): string {
  const fromPhoto = i.closeUpAssetId !== null;
  return materialOf(
    i,
    fromPhoto && !i.skinSet ? null : i.skin,
    fromPhoto && !i.hairSet ? null : i.hair,
  );
}

function materialOf(i: TwinInputs, skin: number | null, hair: number | null): string {
  const f = i.facts;
  return JSON.stringify([
    TWIN_STYLE,
    i.gender,
    [f.heightCm, f.sizeUk, f.bustBand, f.bustCup, f.bustCm, f.waistCm, f.ageBand],
    // His third scale is the waist, hers the hips: her key is as it was before his waist scale.
    [i.adj.shoulders, i.adj.bust, i.gender === 'man' ? i.adj.waist : i.adj.hips],
    skin,
    hair,
    i.skinSet,
    i.hairSet,
    i.closeUpAssetId,
  ]);
}

// The prompt's view of the inputs: resolved stops and age, never the raw facts.
export interface TwinSpec {
  gender: 'woman' | 'man';
  heightCm: number | null;
  sizeUk: number;
  stops: { shoulders: Stop; bust: Stop; hips: Stop; waist: Stop };
  waistDiff: number | null;
  age: number;
  skin: number;
  hair: number;
  skinSet: boolean;
  hairSet: boolean;
  hasFace: boolean;
}

export function twinSpec(i: TwinInputs, hasFace: boolean): TwinSpec {
  const e = effectiveStops(i.facts, i.adj);
  return {
    gender: i.gender,
    heightCm: i.facts.heightCm,
    sizeUk: i.facts.sizeUk ?? TWIN_DEFAULTS.sizeUk,
    stops: { shoulders: e.shoulders, bust: e.bust, hips: e.hips, waist: e.waist },
    waistDiff: e.waistDiff,
    age: twinAge(i.facts.ageBand),
    skin: i.skin,
    hair: i.hair,
    skinSet: i.skinSet,
    hairSet: i.hairSet,
    hasFace,
  };
}

// What a stored model row says the twin is drawn from (shared by the API and the worker).
export interface TwinSource {
  genderIdentity: string | null;
  avatarPrefs: unknown;
  heightCm: number | null;
  sizeUk: number | null;
  bustBand: number | null;
  bustCup: string | null;
  bustCm: number | null;
  waistCm: number | null;
  // His chest (24 Nov): drawn where her bust is.
  chestCm: number | null;
  ageBand: string | null;
  bodyType: string | null;
  headshotAssetId: string | null;
  skinHex: string | null;
  hairHex: string | null;
}

const pick = (prefs: unknown, k: string, max: number): number | undefined => {
  const v = prefs && typeof prefs === 'object' ? (prefs as Record<string, unknown>)[k] : undefined;
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max
    ? (v as number)
    : undefined;
};

export function twinInputsOf(row: TwinSource): TwinInputs {
  const prefs = row.avatarPrefs;
  const skin = pick(prefs, 'skin', 7);
  const hair = pick(prefs, 'hair', HAIR_SWATCHES.length - 1);
  const adj =
    prefs && typeof prefs === 'object' ? (prefs as Record<string, unknown>).adj : undefined;
  const man = row.genderIdentity === 'man';
  return {
    // 'unspecified' rides the woman's catalog, as the cells do.
    gender: man ? 'man' : 'woman',
    facts: {
      heightCm: row.heightCm,
      sizeUk: row.sizeUk,
      bustBand: man ? null : row.bustBand,
      bustCup: man ? null : row.bustCup,
      // His chest was saved as the tape before 24 Nov, and copied to chest_cm then.
      bustCm: man ? (row.chestCm ?? row.bustCm) : row.bustCm,
      waistCm: row.waistCm,
      ageBand: row.ageBand,
    },
    adj: adjFor(adj, row.bodyType, row.genderIdentity),
    skin: skin ?? nearestIndex(row.skinHex, SKIN_SWATCHES, DEFAULT_SKIN),
    hair: hair ?? nearestIndex(row.hairHex, HAIR_SWATCHES, DEFAULT_HAIR),
    skinSet: skin !== undefined,
    hairSet: hair !== undefined,
    closeUpAssetId: row.headshotAssetId,
  };
}

// Anything to draw her from: a close-up, a measurement, a slider or a hand pick. Nothing → the
// catalog. Her age alone is not: she gives it under Style DNA › You, and it shapes a twin only
// alongside the rest (so deleting her twin, which keeps it, leaves her on a Robes model).
export const hasTwinInputs = (i: TwinInputs): boolean =>
  i.closeUpAssetId !== null ||
  Object.entries(i.facts).some(([k, v]) => k !== 'ageBand' && v !== null) ||
  isAdjusted(i.adj) ||
  i.skinSet ||
  i.hairSet;

// The twin's cache key: a short hash of everything it is drawn from (Web Crypto, server-side).
export function twinKey(i: TwinInputs): Promise<string> {
  return hashKey(twinKeyMaterial(i));
}

// Whether the twin on file was drawn from these inputs. Keys made before 10 Nov 2026 also hashed
// the colouring read from her close-up; a twin stored under one still stands, so the change to
// the key never redraws anyone.
export async function isTwinCurrent(stored: string | null, i: TwinInputs): Promise<boolean> {
  if (stored === null) return false;
  return stored === (await twinKey(i)) || stored === (await hashKey(materialOf(i, i.skin, i.hair)));
}

async function hashKey(material: string): Promise<string> {
  const bytes = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(material),
  );
  return [...new Uint8Array(bytes)]
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// What she chose, or what her close-up read. A preset nobody picked is no answer, so it is never
// ringed or named, and the hero's caption leaves it out (redline 27 Oct).
export function chosenTones(m: {
  closeUpUrl: string | null;
  skin: number;
  hair: number;
  skinSet: boolean;
  hairSet: boolean;
}): { skin: number | null; hair: number | null } {
  const read = !!m.closeUpUrl;
  return { skin: read || m.skinSet ? m.skin : null, hair: read || m.hairSet ? m.hair : null };
}

// The stage's status while her twin is made (designs 06–07): one line every TWIN_STATUS_STEP_MS,
// from the first line when a selfie is read, from the drawing's line (`drawingFrom`) when only a
// redraw runs, and from there once the read is done. Never back a line; the last one holds.
export const TWIN_STATUS_STEP_MS = 4_000;
export function twinStatusIndex(o: {
  count: number;
  drawingFrom: number;
  startedReading: boolean;
  reading: boolean;
  elapsedMs: number;
}): number {
  const from = o.startedReading ? 0 : o.drawingFrom;
  const stepped = from + Math.floor(Math.max(0, o.elapsedMs) / TWIN_STATUS_STEP_MS);
  const at = o.reading ? stepped : Math.max(stepped, o.drawingFrom);
  return Math.min(at, o.count - 1);
}
