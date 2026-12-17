// The capture rack (Capture PRD 1c, 10 Nov 2026): the pieces found in her photograph of a look,
// each a row she matches to a piece of hers, adds to her wardrobe, or removes. An unfiled row is a
// proposal that carries its read (`capture`); a filed one is an ordinary piece row. Pure, shared
// by web and native.
import { shade } from '../colour';
import { material } from '../material';
import { MATCH_THRESHOLD } from '../photo-pieces';
import { newProposalKey, type RackRow } from './index';

// One piece of a photo read, as the rack needs it (the contract's ReadPiece is a superset).
export interface FoundPiece {
  index: number;
  label: string;
  category: string;
  categoryL2: string | null;
  color: string | null;
  colourShade: string | null;
  brand: string | null;
  material: string | null;
  cropAssetId: string;
  match: { pieceId: string; confidence: number } | null;
  // Her other pieces it may be, likeliest first (absent on a read from before they were kept).
  alsoMatches?: readonly string[];
}

// Her piece a found piece very likely is: a match at or above the threshold, else none (and then
// her other pieces are none either).
const suggestedOf = (p: FoundPiece): string | null =>
  p.match && p.match.confidence >= MATCH_THRESHOLD ? p.match.pieceId : null;

// The read's pieces as rack rows, in the read's order. A match below the threshold is no
// suggestion: the row reads "No close match in your wardrobe" instead.
export function captureRows(
  readId: string,
  pieces: readonly FoundPiece[],
  newKey: () => string = () => newProposalKey(),
): RackRow[] {
  return [...pieces]
    .sort((a, b) => a.index - b.index)
    .map((p) => {
      const key = newKey();
      const name = p.label.trim().slice(0, 120) || p.category;
      const brand = (p.brand ?? '').trim().slice(0, 60);
      return {
        key,
        pieceId: null,
        name,
        category: p.category,
        categoryL2: p.categoryL2,
        brand: brand || null,
        role: null,
        proposal: {
          key,
          name,
          category: p.category,
          color: (shade(p.colourShade)?.name ?? p.color ?? '').slice(0, 40),
          brand,
          retailerHint: '',
          pricePoint: '',
          role: null,
          wishlisted: false,
          wishlistItemId: null,
          capture: {
            readId,
            index: p.index,
            cropAssetId: p.cropAssetId,
            material: p.material,
            suggestedPieceId: suggestedOf(p),
            alsoSuggestedIds: suggestedOf(p)
              ? [...new Set(p.alsoMatches ?? [])].filter((id) => id !== suggestedOf(p)).slice(0, 4)
              : [],
          },
        },
      };
    });
}

export const isCaptureRow = (row: RackRow): boolean => !!row.proposal?.capture;

// The unfiled row's small caps: CATEGORY · COLOUR · MATERIAL, each only when the read saw it.
export function captureEyebrow(row: RackRow, category: string): string {
  const colour = row.proposal?.color?.trim() ?? '';
  const made = material(row.proposal?.capture?.material)?.name ?? '';
  return [category, colour, made].filter(Boolean).join(' · ');
}

// Rows she removed, each with where it stood, so Undo puts every one back in place (1c.6).
export interface RemovedRow {
  row: RackRow;
  at: number;
}

export function removeRow(
  rows: readonly RackRow[],
  removed: readonly RemovedRow[],
  key: string,
): { rows: RackRow[]; removed: RemovedRow[] } {
  const at = rows.findIndex((r) => r.key === key);
  const row = rows[at];
  if (!row) return { rows: [...rows], removed: [...removed] };
  return { rows: rows.filter((r) => r.key !== key), removed: [...removed, { row, at }] };
}

// Undo: every removed row back where it stood, last removed first so the places still hold.
export function restoreRows(rows: readonly RackRow[], removed: readonly RemovedRow[]): RackRow[] {
  const out = [...rows];
  for (const { row, at } of [...removed].reverse()) {
    if (out.some((r) => r.key === row.key)) continue;
    out.splice(Math.min(at, out.length), 0, row);
  }
  return out;
}

// Matched or added: the row becomes her piece, or a wish from her wishlist as a piece to find
// (TestFlight 20 Nov), in the same place. Neither is hung twice; the found row just goes. The
// filed row remembers the found row it was, so her picture, drawn wearing the found piece, stays
// current: it is the same piece, now filed (Annie, 26 Nov).
export function fileRow(rows: readonly RackRow[], key: string, piece: RackRow): RackRow[] {
  const wishId = piece.proposal?.wishlistItemId ?? null;
  const same = (r: RackRow) =>
    piece.pieceId !== null
      ? r.pieceId === piece.pieceId
      : wishId !== null && r.proposal?.wishlistItemId === wishId;
  if (rows.some(same)) return rows.filter((r) => r.key !== key);
  const from = rows.find((r) => r.key === key);
  const filedFrom = from && isCaptureRow(from) ? { filedFrom: key } : {};
  return rows.map((r) => (r.key === key ? { ...piece, ...filedFrom } : r));
}

// True when `after` is `before` with found rows filed in place (`fileRow`) and nothing else
// changed: the picture still wears it, so the change does not count against the picture.
export function filesOnly(before: readonly RackRow[], after: readonly RackRow[]): boolean {
  if (before.length !== after.length) return false;
  let filed = false;
  for (const [i, row] of after.entries()) {
    const was = before[i] as RackRow;
    if (row === was) continue;
    if (!row.filedFrom || row.filedFrom !== was.key || !isCaptureRow(was)) return false;
    filed = true;
  }
  return filed;
}

// The rows `after` takes off `before` and the rows it puts on, matched by key: a row whose key
// stays and that stays found (or stays filed) is the same row, whatever else it carries.
function exchanged(before: readonly RackRow[], after: readonly RackRow[]) {
  const same = (rows: readonly RackRow[]) =>
    new Map(rows.map((r) => [r.key, isCaptureRow(r)] as const));
  const was = same(before);
  const now = same(after);
  return {
    off: before.filter((r) => now.get(r.key) !== isCaptureRow(r)),
    on: after.filter((r) => was.get(r.key) !== isCaptureRow(r)),
  };
}

// True when `after` only files found rows (as `fileRow` does) or puts filed rows back as the
// found rows they were (the filing's Undo): on a saved look that is written at once and never
// waits for Update look (Liberty, 17 Dec: filing her found pieces raised it). Matched by key, not
// place: a rack read back from the server comes in its own order, without `filedFrom`.
export function refiles(before: readonly RackRow[], after: readonly RackRow[]): boolean {
  if (before.length !== after.length) return false;
  const { off, on } = exchanged(before, after);
  if (off.length === 0 || off.length !== on.length) return false;
  const found = (rows: readonly RackRow[]) => rows.filter(isCaptureRow).length;
  // Every row taken off is a found row filed, or a filed row put back as found.
  return found(off) + found(on) === off.length;
}

// The filings (or their Undos) between `before` and `after` carried onto `base`, the rack as
// saved, so a saved look's other waiting changes are not written with them.
export function fileOnto(
  base: readonly RackRow[],
  before: readonly RackRow[],
  after: readonly RackRow[],
): RackRow[] {
  const { off, on } = exchanged(before, after);
  const gone = new Set(off.map((r) => r.key));
  const kept = base.filter((r) => !gone.has(r.key));
  return [...kept, ...on];
}

export const filedCount = (rows: readonly RackRow[]): number =>
  rows.filter((r) => r.pieceId !== null).length;

// What the Pieces tab of a look from her photograph shows (1c.3 to 1c.6).
//   ask      the dashed Find the pieces card, with "Skip, keep just the photo"
//   photo    the same card, optional (she skipped, or the look is saved with no pieces)
//   finding  the read is running
//   failed   the read failed: Retry, and the photo is kept
//   rack     the rows
//   clear    every found row removed
export type CaptureStage = 'ask' | 'photo' | 'finding' | 'failed' | 'rack' | 'clear';

export function captureStage(s: {
  rows: number;
  finding: boolean;
  failed: boolean;
  // She tapped Skip, or the look is already saved.
  settled: boolean;
  // Rows were found in this sitting and she removed them all.
  cleared: boolean;
}): CaptureStage {
  if (s.finding) return 'finding';
  if (s.rows > 0) return 'rack';
  if (s.failed) return 'failed';
  if (s.cleared) return 'clear';
  return s.settled ? 'photo' : 'ask';
}

// A found row's crop as the server hands it over (the contract's PieceImage is a superset). Its
// renditions are made after the read job finishes, from the S3 event, so a crop is `pending` for
// a few seconds after its row lands (tester trial 25 Nov: the found rows showed no pictures until
// the look was fetched again for something else).
export interface CropImage {
  assetId: string;
  status: 'pending' | 'ready' | 'failed';
  renditions: readonly unknown[];
}

// The row's crop before anything about it has come back: drawn as the row's loading state, never
// as a piece with no photograph.
export interface PendingCrop {
  assetId: string;
  status: 'pending';
  width: null;
  height: null;
  blurhash: null;
  renditions: never[];
}

// Whether a look holds a found row whose crop is still being made: a page showing its rack asks
// again until it lands, as `pictureLanding` does for the picture.
export function cropsLanding(
  look: { captureImages?: Readonly<Record<string, Pick<CropImage, 'status'>>> } | undefined,
): boolean {
  return Object.values(look?.captureImages ?? {}).some((c) => c.status === 'pending');
}

// The reads whose crops a rack fetches for itself: those of its found rows the look holds no crop
// for. A draft writes its rows through at once and the look comes back with their crops; a saved
// look writes the found rows at once too (D1), but a row it holds only on her phone until Update
// look, or one written before the look comes back, has none there yet.
export function cropReads(
  rows: readonly RackRow[],
  look: { status: string; captureImages: Readonly<Record<string, unknown>> },
): string[] {
  if (look.status === 'draft') return [];
  const ids = rows.flatMap((r) => {
    const capture = r.proposal?.capture;
    return capture && !(r.key in look.captureImages) ? [capture.readId] : [];
  });
  return [...new Set(ids)];
}

// The crop to draw for a found row: whichever of the look's and the read's has landed, else the
// one still being made, else a stand-in for the row's crop so the row shows its loading state. A
// crop that failed shows no photograph.
export function captureImage<I extends CropImage>(
  row: RackRow,
  fromLook: I | undefined,
  fromRead: I | undefined,
): I | PendingCrop | null {
  const ready = [fromLook, fromRead].find((c) => c?.status === 'ready');
  if (ready) return ready;
  const pending = [fromLook, fromRead].find((c) => c?.status === 'pending');
  if (pending) return pending;
  if (fromLook || fromRead) return null;
  const assetId = row.proposal?.capture?.cropAssetId;
  return assetId
    ? { assetId, status: 'pending', width: null, height: null, blurhash: null, renditions: [] }
    : null;
}

// The pill on a look from her photograph (Edit look redesign, 1 Dec): her model is drawn only
// when she asks. Dress your model once pieces are found and before the first picture; on a draft,
// Update model once a piece is removed, swapped or added after it (filing a found piece keeps the
// picture current, so it raises nothing); nothing while a picture is being drawn. A saved one (the
// onboarding's saved looks, Liberty 17 Dec) carries Dress your model too, until her model is drawn:
// its later changes wait for Update look at its foot, and while one waits the pill gives way to it.
// A hand-built draft dresses as she builds it, so it has no pill.
export type CapturePill = 'dress' | 'update' | null;

export function capturePill(s: {
  rows: number;
  // A picture has been drawn, or asked for, at least once.
  drawn: boolean;
  drawing: boolean;
  stale: boolean;
  // A saved look, and whether a change of hers waits for its Update look.
  saved?: boolean;
  waiting?: boolean;
}): CapturePill {
  if (s.rows === 0 || s.drawing) return null;
  if (s.saved) return s.drawn || s.waiting ? null : 'dress';
  if (!s.drawn) return 'dress';
  return s.stale ? 'update' : null;
}

// What her model is being dressed in, one line under "Dressing your model" (design 04): each
// piece by the last word of its name ("Cream fringe knit" → knit), the first capitalised.
export function dressingLine(rows: readonly Pick<RackRow, 'name'>[]): string {
  const words = rows
    .map((r) => r.name.trim().split(/\s+/).pop()?.toLowerCase() ?? '')
    .filter(Boolean);
  const line = words.join(' · ');
  return line.charAt(0).toUpperCase() + line.slice(1);
}

// The pieces a read has found so far (its first step, Edit look redesign 02), each with a stable
// key for its loading row: its category and name, and how many of that name came before it.
export function foundKeys<P extends { label: string; category: string }>(
  pieces: readonly P[],
): { key: string; piece: P }[] {
  const seen = new Map<string, number>();
  return pieces.map((piece) => {
    const id = `${piece.category}:${piece.label}`;
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    return { key: `${id}:${n}`, piece };
  });
}

// Her pieces a found row may be, likeliest first (Looks like your…).
export function suggestedIds(row: RackRow): string[] {
  const capture = row.proposal?.capture;
  return capture?.suggestedPieceId
    ? [capture.suggestedPieceId, ...(capture.alsoSuggestedIds ?? [])]
    : [];
}

// × on Looks like your… (not mine): the piece the strip named goes, and the next likeliest, when
// the read kept one, stands in its place (Annie, 27 Nov). `shown`: the piece the strip named, when
// it was not the likeliest (that one is on the rack already, or gone from her wardrobe); it goes
// with every piece before it.
export function dismissSuggestion(
  rows: readonly RackRow[],
  key: string,
  shown?: string,
): RackRow[] {
  return rows.map((r) => {
    const capture = r.proposal?.capture;
    if (r.key !== key || !r.proposal || !capture) return r;
    const ids = suggestedIds(r);
    const from = shown ? Math.max(ids.indexOf(shown), 0) : 0;
    const [next = null, ...rest] = ids.slice(from + 1);
    return {
      ...r,
      proposal: {
        ...r.proposal,
        capture: { ...capture, suggestedPieceId: next, alsoSuggestedIds: rest },
      },
    };
  });
}
