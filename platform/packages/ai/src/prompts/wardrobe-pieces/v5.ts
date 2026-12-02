import { z } from 'zod';
import {
  Output as AnalyseOutput,
  buildUser as buildAnalyseUser,
  fakeOutput as fakeAnalyseOutput,
  WORN_RULE,
} from '../wardrobe-analyse/v6';
import {
  Box,
  buildUser as buildUserV4,
  type ClosetEntry,
  fakeOutput as fakeOutputV4,
  fieldRules as fieldRulesV4,
  type Output,
  type ReadPiece,
} from './v4';

// v5 (2026-12-01): the read in two steps, for speed. One call that wrote every field of every
// piece took 30 s for five pieces and 63 s for eight on staging (Annie, 1 Dec: "it feels like
// it's broken"), its time growing with each piece's ~25 fields. Now a short first call finds the
// pieces — each one's name, category, box, whether it is worn and her piece it matches — and then
// each piece's fields are read by the single read's own rules (wardrobe-analyse v6), one call per
// piece, all at once. The two are stitched back into v4's Output, so everything downstream (the
// pair fold, the match, the crops, filing) is unchanged.
export * from './v4';
export const VERSION = 5;

// Each step is its own ledger line, so its cost and time read apart from the other's.
export const FIND_FEATURE = 'wardrobe.pieces.find';
export const DETAIL_FEATURE = 'wardrobe.pieces.detail';

const Category = AnalyseOutput.shape.category;

export const FoundPiece = z.object({
  label: z.string().max(80),
  category: Category,
  box: Box,
  worn: z.boolean(),
  wardrobe_index: z.number().int(),
  match_confidence: z.number(),
  // Her next likeliest pieces after `wardrobe_index`, for Looks like your… once she says the first
  // is not it (Annie, 27 Nov; from PR 281).
  also_indexes: z.array(z.number().int()).max(2),
});
export type FoundPiece = z.infer<typeof FoundPiece>;

export const FindOutput = z.object({
  no_item_detected: z.boolean(),
  pieces: z.array(FoundPiece).max(20),
});
export type FindOutput = z.infer<typeof FindOutput>;

// The single read's own lines for the fields the first step asks, so the name it gives a piece
// reads exactly as the full read's would.
function ruleLine(field: string): string {
  const rules = fieldRulesV4();
  const at = rules.indexOf(`"${field}":`);
  if (at < 0) return '';
  const end = rules.indexOf('\n', at);
  return `${rules.slice(at, end < 0 ? undefined : end)}\n`;
}

export function findRules(): string {
  return `${ruleLine('label')}${ruleLine('category')}${WORN_RULE}`;
}

export const ALSO_RULE = `"also_indexes": up to two OTHER numbers of owned pieces this piece may also be, likeliest first — the same kind of garment and colour, never the "wardrobe_index" one; [] when there is none, when "wardrobe_index" is -1, or when she has no pieces filed.`;

// The first step: v4's prompt with only the fields it needs (the box and the match lines stay),
// and her next likeliest pieces.
export function buildFindUser(closet: readonly ClosetEntry[]): string {
  return `${buildUserV4(closet).replace(fieldRulesV4(), findRules())}\n${ALSO_RULE}`;
}

// Her next likeliest pieces for each piece of the finished read, by her pieces' ids: the first
// step's `also_indexes` for the found piece of the same name and category, read against the list
// the prompt numbered, the matched piece and any number outside the list left out.
export function alsoMatchesOf(
  found: FindOutput,
  pieces: readonly { label: string; category: string; match: { pieceId: string } | null }[],
  closet: readonly ClosetEntry[],
): string[][] {
  return pieces.map((piece) => {
    if (!piece.match) return [];
    const f = found.pieces.find((x) => x.label === piece.label && x.category === piece.category);
    const ids = (f?.also_indexes ?? [])
      .map((i) => closet[i]?.id)
      .filter((id): id is string => !!id && id !== piece.match?.pieceId);
    return [...new Set(ids)].slice(0, 4);
  });
}

const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;

// The second step, for one piece: the single read's prompt, told which piece of the photo it is
// reading, by its name and where it sits.
export function buildDetailUser(piece: Pick<FoundPiece, 'label' | 'category' | 'box'>): string {
  const { x, y, w, h } = piece.box;
  return `This photo holds several pieces. Read ONLY this one: the ${piece.category.toLowerCase()} named "${piece.label}", which sits ${pct(x)} from the left and ${pct(y)} from the top of the photo, ${pct(w)} wide and ${pct(h)} tall. Ignore every other piece in the photo.

${buildAnalyseUser()}`;
}

// The two steps stitched into v4's Output: the detail read's fields, with the first step's name,
// category, box, worn and match. A piece whose detail read failed keeps what the first step
// found (its name, category and box), its other fields empty, rather than losing the piece.
export function stitch(found: FindOutput, details: readonly (AnalyseOutput | null)[]): Output {
  if (found.no_item_detected) return { no_item_detected: true, pieces: [] };
  const empty = fakeAnalyseOutput();
  const pieces: ReadPiece[] = found.pieces.map((f, i) => {
    const d = details[i];
    const fields =
      d && !d.no_item_detected
        ? d
        : {
            ...empty,
            brand: '',
            ai_generated_notes: '',
            defining_detail: '',
            category_l2: '',
            category_l3: '',
          };
    const { no_item_detected: _n, ...rest } = fields;
    return {
      ...rest,
      label: f.label,
      category: f.category,
      worn: f.worn,
      box: f.box,
      wardrobe_index: f.wardrobe_index,
      match_confidence: f.match_confidence,
    };
  });
  return { no_item_detected: false, pieces };
}

// Offline fixtures: the first step is v4's fixture reduced to what it asks; each detail is the
// single read's fixture under that piece's name.
export function fakeFindOutput(closetCategories: readonly string[] = []): FindOutput {
  const v4 = fakeOutputV4(closetCategories);
  return {
    no_item_detected: v4.no_item_detected,
    pieces: v4.pieces.map((p) => ({
      label: p.label,
      category: p.category,
      box: p.box,
      worn: p.worn,
      wardrobe_index: p.wardrobe_index,
      match_confidence: p.match_confidence,
      also_indexes: [],
    })),
  };
}

export function fakeDetailOutput(user: string): AnalyseOutput {
  const label = /named "([^"]+)"/.exec(user)?.[1] ?? '';
  // The piece's own fields from v4's fixture, as the single call wrote them; else the single
  // read's fixture under its name.
  const own = fakeOutputV4().pieces.find((p) => p.label === label);
  if (own) {
    const { box: _b, wardrobe_index: _w, match_confidence: _m, ...fields } = own;
    return { ...fields, no_item_detected: false };
  }
  return { ...fakeAnalyseOutput(), label };
}
