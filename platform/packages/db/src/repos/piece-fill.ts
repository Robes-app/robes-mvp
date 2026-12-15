import { resolveTaxonomy } from '@robes/core';
import { sql } from 'kysely';
import type { Db } from '../client';
import type { UserId } from '../ids';

// What a later read of a piece's photograph found: its category, its shape, its defining detail,
// its colour and its material. Each is filed only where the piece has none (`fillRead`).
export interface PieceFill {
  category?: { categoryL2: string; categoryL3: string | null } | null;
  shape?: readonly string[];
  detail?: string | null;
  colour?: {
    color: string;
    colourShade: string;
    colourExtra: readonly string[];
    print: string | null;
    // The read was unsure of the colour (wardrobe-analyse's colour_check).
    check?: boolean;
  } | null;
  material?: string | null;
}

const EMPTY = sql<string>`'{}'::jsonb`;
// item_dna.structural_dna.silhouette_fit holds at least one word.
export const HAS_SHAPE = sql<boolean>`(case when jsonb_typeof(item_dna -> 'structural_dna' -> 'silhouette_fit') = 'array' then jsonb_array_length(item_dna -> 'structural_dna' -> 'silhouette_fit') > 0 else false end)`;
// Filed before anything said what it is: no subcategory, and the category at its default.
const NO_CATEGORY = sql<boolean>`(category_l2 is null and category = 'Other')`;
export const NO_COLOUR = sql<boolean>`(color is null and colour_shade is null)`;

// Adds what a read found to a piece and never writes over anything: a category only onto a piece
// that has none (the taxonomy decides it, as when she files one), a colour only onto a piece
// with no colour at all (with its extra shades and print when those are empty too), a material
// only where there is none, the shape only where there is none, and the detail only where there
// is none and she has never answered it (`detail_hers`). `marks` are item_dna flags saying what
// the photograph has now been asked (`detail_read`, `fill_read`). Every right-hand side reads the
// row as it was, so the checks agree with each other. False when the piece is not hers or gone.
export async function fillRead(
  db: Db,
  userId: UserId,
  pieceId: string,
  fill: PieceFill,
  marks: readonly ('detail_read' | 'fill_read')[] = [],
): Promise<boolean> {
  const shape = fill.shape?.length
    ? sql`case when ${HAS_SHAPE} then '{}'::jsonb else jsonb_build_object('silhouette_fit', ${JSON.stringify(fill.shape)}::jsonb) end`
    : EMPTY;
  const detail = fill.detail
    ? sql`case when item_dna ? 'detail_hers' or (item_dna -> 'structural_dna' ->> 'defining_detail') is not null then '{}'::jsonb else jsonb_build_object('defining_detail', ${fill.detail}::text) end`
    : EMPTY;
  // A structural_dna that is not an object is left exactly as it is.
  const structural = sql`case when item_dna -> 'structural_dna' is null or jsonb_typeof(item_dna -> 'structural_dna') = 'object' then jsonb_build_object('structural_dna', coalesce(item_dna -> 'structural_dna', '{}'::jsonb) || ${shape} || ${detail}) else '{}'::jsonb end`;
  const c = fill.colour;
  const tax = fill.category
    ? resolveTaxonomy(fill.category.categoryL2, fill.category.categoryL3)
    : null;
  const check = c?.check
    ? sql`case when ${NO_COLOUR} then '{"colour_check": true}'::jsonb else '{}'::jsonb end`
    : EMPTY;
  const flags = sql`${JSON.stringify(Object.fromEntries(marks.map((k) => [k, true])))}::jsonb`;
  const res = await db
    .updateTable('wardrobeItems')
    .set({
      ...(tax
        ? {
            category: sql<string>`case when ${NO_CATEGORY} then ${tax.category}::text else category end`,
            categoryL2: sql<string>`case when ${NO_CATEGORY} then ${tax.categoryL2}::text else category_l2 end`,
            categoryL3: sql<string>`case when ${NO_CATEGORY} then ${tax.categoryL3}::text else category_l3 end`,
          }
        : {}),
      ...(c
        ? {
            color: sql<string>`case when ${NO_COLOUR} then ${c.color}::text else color end`,
            colourShade: sql<string>`case when ${NO_COLOUR} then ${c.colourShade}::text else colour_shade end`,
            colourExtra: sql<
              string[]
            >`case when ${NO_COLOUR} and cardinality(colour_extra) = 0 then ${sql.val([...c.colourExtra])}::text[] else colour_extra end`,
            print: sql<string>`case when ${NO_COLOUR} then coalesce(print, ${c.print}::text) else print end`,
          }
        : {}),
      ...(fill.material
        ? { material: sql<string>`coalesce(material, ${fill.material}::text)` }
        : {}),
      itemDna: sql<string>`item_dna || ${structural} || ${check} || ${flags}`,
    })
    .where('userId', '=', userId)
    .where('id', '=', pieceId)
    .where('deletedAt', 'is', null)
    .executeTakeFirst();
  return res.numUpdatedRows > 0n;
}
