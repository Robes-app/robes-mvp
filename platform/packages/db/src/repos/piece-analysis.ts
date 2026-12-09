import type { PieceLength } from '@robes/core/wardrobe';
import { sql } from 'kysely';
import type { Db } from '../client';
import type { UserId } from '../ids';
import { fillRead, type PieceFill } from './piece-fill';
import { herLength } from './wardrobe';

export interface PieceAnalysis {
  label: string;
  categoryL2: string | null;
  categoryL3: string | null;
  category: string;
  color: string | null;
  colourShade: string | null;
  colourExtra: string[];
  print: string | null;
  material: string | null;
  brand: string | null;
  price: number | null;
  currency: string | null;
  size: string | null;
  notes: string | null;
  itemDna: Record<string, unknown>;
}

const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

// Her own words for a piece's defining detail (or her clearing it) outlive any read of its photo.
function keepHerDetail(stored: unknown, readShape: unknown): Record<string, unknown> {
  const prior = asRecord(stored);
  if (prior.detail_hers !== true) return {};
  const { defining_detail: _read, ...shape } = asRecord(readShape);
  const hers = asRecord(prior.structural_dna).defining_detail;
  return {
    detail_hers: true,
    structural_dna: { ...shape, ...(typeof hers === 'string' ? { defining_detail: hers } : {}) },
  };
}

// Her length for the piece (plan 2026-12-08-piece-length) outlives any read of its photo too.
function keepHerLength(stored: unknown): Record<string, unknown> {
  const hers = asRecord(stored).length_hers;
  return typeof hers === 'string' ? { length_hers: hers } : {};
}

// What an older piece lacks that the drawing prompts read from its photo: its defining detail
// (never asked before wardrobe-analyse v6 stamped `detail_read`, and not answered by her), its
// shape (structural_dna.silhouette_fit: a pasted link's read and the legacy app never filed one)
// and any colour at all.
const NEEDS_DETAIL = sql<boolean>`not (w.item_dna ?| array['detail_read', 'detail_hers'])`;
const NEEDS_SHAPE = sql<boolean>`not (case when jsonb_typeof(w.item_dna -> 'structural_dna' -> 'silhouette_fit') = 'array' then jsonb_array_length(w.item_dna -> 'structural_dna' -> 'silhouette_fit') > 0 else false end)`;
const NEEDS_COLOUR = sql<boolean>`(w.color is null and w.colour_shade is null)`;

// A piece due the re-read: one of the three is missing, the re-read has not asked its photograph
// yet (`fill_read`, so a photograph that cannot tell is asked once), and a photograph of hers is
// in the bucket to read.
const fillDue = (db: Db) =>
  db
    .selectFrom('wardrobeItems as w')
    .innerJoin('assets as a', (join) =>
      join.onRef('a.id', '=', 'w.imageAssetId').onRef('a.userId', '=', 'w.userId'),
    )
    .where('w.deletedAt', 'is', null)
    .where('w.status', '=', 'ready')
    .where('a.status', '=', 'ready')
    .where('a.provider', '=', 's3')
    .where('a.deletedAt', 'is', null)
    .where(sql<boolean>`not (w.item_dna ? 'fill_read')`)
    .where(sql<boolean>`(${NEEDS_DETAIL} or ${NEEDS_SHAPE} or ${NEEDS_COLOUR})`);

// The one-off re-read of existing wardrobes (cutout brief §8; extended 2 Dec for shape and
// colour). System work across users: it reads ids, labels and what each piece lacks, and writes
// only through `fill`, which adds where a field is empty and never writes over anything.
export function detailRereadRepo(db: Db) {
  return {
    async count(): Promise<{ pieces: number; users: number }> {
      const row = await fillDue(db)
        .select(({ fn }) => [
          fn.countAll<string>().as('pieces'),
          fn.count<string>('w.userId').distinct().as('users'),
        ])
        .executeTakeFirst();
      return { pieces: Number(row?.pieces ?? 0), users: Number(row?.users ?? 0) };
    },

    // Keyset-paged by piece id, each with what it lacks, so its photograph is asked only that.
    due(opts: { limit: number; afterId?: string | undefined }) {
      let q = fillDue(db)
        .select([
          'w.id',
          'w.userId',
          'w.label',
          'w.category',
          'w.imageAssetId',
          NEEDS_DETAIL.as('needsDetail'),
          NEEDS_SHAPE.as('needsShape'),
          NEEDS_COLOUR.as('needsColour'),
        ])
        .orderBy('w.id')
        .limit(opts.limit)
        .$narrowType<{ imageAssetId: string }>();
      if (opts.afterId) q = q.where('w.id', '>', opts.afterId);
      return q.execute();
    },

    // What the photograph said, added only where the piece has nothing (`fillRead`), and the
    // piece marked as asked: `fill_read`, and `detail_read` when the detail was asked.
    fill(userId: UserId, pieceId: string, fill: PieceFill, askedDetail: boolean): Promise<boolean> {
      return fillRead(
        db,
        userId,
        pieceId,
        fill,
        askedDetail ? ['detail_read', 'fill_read'] : ['fill_read'],
      );
    },
  };
}

// Worker-side access for the wardrobe_analyse job; always scoped by the job owner's id.
export function pieceAnalysisRepo(db: Db) {
  return {
    // Her length for her piece, said in a look's prompt ("it goes to my ankles", look-ask v8): the
    // same answer as the piece page's Length row (plan 2026-12-08-piece-length). False when the
    // piece is not hers.
    // Her piece's name made to agree with a length she said (look-ask, "Full length jeans" →
    // "Cropped jeans"; core renameFor). False when the piece is not hers.
    async rename(userId: UserId, pieceId: string, label: string): Promise<boolean> {
      const res = await db
        .updateTable('wardrobeItems')
        .set({ label: label.slice(0, 120) })
        .where('userId', '=', userId)
        .where('id', '=', pieceId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    async setLength(userId: UserId, pieceId: string, length: PieceLength): Promise<boolean> {
      const res = await db
        .updateTable('wardrobeItems')
        .set({ itemDna: herLength(length) })
        .where('userId', '=', userId)
        .where('id', '=', pieceId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    forAnalysis(userId: UserId, pieceId: string) {
      return db
        .selectFrom('wardrobeItems as w')
        .leftJoin('assets as a', (join) =>
          join.onRef('a.id', '=', 'w.imageAssetId').onRef('a.userId', '=', 'w.userId'),
        )
        .select(['w.id', 'w.status', 'w.label', 'w.imageAssetId', 'a.status as assetStatus'])
        .where('w.userId', '=', userId)
        .where('w.id', '=', pieceId)
        .where('w.deletedAt', 'is', null)
        .executeTakeFirst();
    },

    // Fills a reading piece; anything she already typed (or picked, like a material) is kept.
    async apply(userId: UserId, pieceId: string, a: PieceAnalysis): Promise<void> {
      const current = await db
        .selectFrom('wardrobeItems')
        .select([
          'status',
          'label',
          'brand',
          'price',
          'currency',
          'size',
          'notes',
          'material',
          'itemDna',
        ])
        .where('userId', '=', userId)
        .where('id', '=', pieceId)
        .executeTakeFirst();
      if (!current) return;
      // Robes' doubt about a material or a brand she has already answered is no doubt at all.
      const { material_check, brand_check, ...rest } = a.itemDna;
      const itemDna = {
        ...rest,
        ...(current.material ? {} : { material_check }),
        ...(current.brand ? {} : { brand_check }),
        ...keepHerDetail(current.itemDna, rest.structural_dna),
        ...keepHerLength(current.itemDna),
      };
      await db
        .updateTable('wardrobeItems')
        .set({
          // A reading piece carries a placeholder label; one she typed is kept.
          label:
            current.status === 'reading' || !current.label.trim()
              ? a.label || current.label
              : current.label,
          category: a.category,
          categoryL2: a.categoryL2,
          categoryL3: a.categoryL3,
          color: a.color,
          colourShade: a.colourShade,
          colourExtra: a.colourExtra,
          print: a.print,
          material: current.material ?? a.material,
          brand: current.brand ?? a.brand,
          price: current.price ?? a.price,
          currency: current.currency ?? a.currency,
          size: current.size ?? a.size,
          notes: current.notes ?? a.notes,
          itemDna: JSON.stringify(itemDna),
          status: 'ready',
        })
        .where('userId', '=', userId)
        .where('id', '=', pieceId)
        .execute();
    },

    // A read that found nothing (or could not run) leaves no piece behind: the row only ever
    // held a placeholder while it read, so it goes rather than sitting in the wardrobe as a
    // failed "New piece" (Add Piece redline 04c). A piece the read already filled is kept.
    // A read she asked for again on a piece she already has (Try again, audit F3): it never goes;
    // a read that still finds nothing leaves it as it was, "couldn't see a piece", hers to name.
    async markFailed(userId: UserId, pieceId: string): Promise<boolean> {
      const res = await db
        .updateTable('wardrobeItems')
        .set({ status: 'failed' })
        .where('userId', '=', userId)
        .where('id', '=', pieceId)
        .where('status', '=', 'reading')
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    async discard(userId: UserId, pieceId: string): Promise<boolean> {
      const res = await db
        .deleteFrom('wardrobeItems')
        .where('userId', '=', userId)
        .where('id', '=', pieceId)
        .where('status', '=', 'reading')
        .executeTakeFirst();
      return res.numDeletedRows > 0n;
    },
  };
}
