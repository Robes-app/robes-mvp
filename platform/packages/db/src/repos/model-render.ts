import { stoodOnOf } from '@robes/core/avatar';
import { sql } from 'kysely';
import type { Db } from '../client';
import type { UserId } from '../ids';
import { failTwin, modelRow } from './model';

// Worker side of "see it on me": the look's pieces and where the render lands. Scoped by the job
// owner's id (SEC-16/22): only her own look, her own pieces and her own model.
export function modelRenderRepo(db: Db) {
  return {
    async look(userId: UserId, lookId: string) {
      const look = await db
        .selectFrom('looks')
        .select([
          'id',
          'name',
          'renderKey',
          'renderStatus',
          'styling',
          'pictureNote',
          'proposals',
          // The last fresh picture and what it was drawn on (avatar v20's anchored redraw).
          'renderAnchorAssetId',
          'renderAnchor',
        ])
        .where('userId', '=', userId)
        .where('id', '=', lookId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      if (!look) return undefined;
      const pieces = await db
        .selectFrom('lookPieces as lp')
        .innerJoin('wardrobeItems as w', (j) =>
          j.onRef('w.id', '=', 'lp.wardrobeItemId').onRef('w.userId', '=', 'lp.userId'),
        )
        .leftJoin('assets as a', (j) =>
          j.onRef('a.id', '=', 'w.imageAssetId').onRef('a.userId', '=', 'w.userId'),
        )
        .select([
          'w.id',
          'w.label',
          'w.category',
          'w.color',
          'w.brand',
          'w.imageAssetId',
          // The catalogue's picture of a piece saved from the Shop: drawn before her photo.
          'w.pictureUrl',
          'a.status as assetStatus',
          // What defines it, as her photo read it (avatar v7, style-piece v11).
          sql<unknown>`w.item_dna -> 'structural_dna' -> 'silhouette_fit'`.as('shape'),
          // Its one defining detail (wardrobe-analyse v6, or her own words for it).
          sql<unknown>`w.item_dna -> 'structural_dna' -> 'defining_detail'`.as('detail'),
          // Where its hem falls, as she set it (plan 2026-12-08-piece-length).
          'w.categoryL2',
          'w.categoryL3',
          sql<unknown>`w.item_dna -> 'length_hers'`.as('length'),
          // When it was added: a name's length is trusted only from the 9 Dec read (pieceLength).
          'w.createdAt',
        ])
        .where('lp.userId', '=', userId)
        .where('lp.lookId', '=', lookId)
        .where('w.deletedAt', 'is', null)
        .orderBy('lp.position')
        .execute();
      return { look, pieces };
    },

    // Which of her assets are ready to show the image model: the photographs of the look's
    // proposals (a piece found in her photograph, a seeded piece's still). Read by her id alone,
    // so a proposal naming an asset that is not hers is drawn from its words. Each maps to its
    // catalog base when its file is a shared seed picture (catalog/seeds/…), else null.
    async readyAssets(
      userId: UserId,
      assetIds: readonly string[],
    ): Promise<Map<string, string | null>> {
      if (assetIds.length === 0) return new Map();
      const rows = await db
        .selectFrom('assets')
        .select(['id', 'catalogBase'])
        .where('userId', '=', userId)
        .where('id', 'in', [...assetIds])
        .where('status', '=', 'ready')
        .where('deletedAt', 'is', null)
        .execute();
      return new Map(rows.map((r) => [r.id, r.catalogBase]));
    },

    // Lands only if the look still wants this render (she may have changed model or rack since).
    // The key names the model it stood on; the row remembers (plan 2026-11-05 §2.4). A fresh
    // picture is shown again; it leads only when she had hidden Robes' picture, else the cover
    // she chose stays in front (D19; Annie, 6 Nov). A picture drawn fresh (`anchor`) becomes the
    // one later redraws anchor on; an anchored one leaves the anchor as it was (avatar v20).
    async setRender(
      userId: UserId,
      lookId: string,
      renderKey: string,
      assetId: string,
      anchor?: Record<string, unknown>,
    ): Promise<boolean> {
      const res = await db
        .updateTable('looks')
        .set({
          ...(anchor ? { renderAnchorAssetId: assetId, renderAnchor: JSON.stringify(anchor) } : {}),
          renderStatus: 'ready',
          renderAssetId: assetId,
          renderClaimedAt: null,
          stoodOn: stoodOnOf(renderKey),
          robesHidden: false,
          recordImage: sql<
            string | null
          >`case when robes_hidden then 'model' else record_image end`,
        })
        .where('userId', '=', userId)
        .where('id', '=', lookId)
        .where('renderKey', '=', renderKey)
        .executeTakeFirst();
      return res.numUpdatedRows > 0n;
    },

    async failRender(userId: UserId, lookId: string, renderKey: string) {
      await db
        .updateTable('looks')
        .set({ renderStatus: 'failed' })
        .where('userId', '=', userId)
        .where('id', '=', lookId)
        .where('renderKey', '=', renderKey)
        .where('renderStatus', '=', 'pending')
        .execute();
    },

    // The cell the render stands on; the catalog is shared (no user data in it).
    cell(key: string) {
      return db
        .selectFrom('avatarCells')
        .select(['id', 'status', 'bucketKey', 'contentType'])
        .where('id', '=', key)
        .executeTakeFirst();
    },

    // Her model and twin inputs, read by the job owner's id.
    model(userId: UserId) {
      return modelRow(db, userId);
    },

    // Lands only if this is still the twin she asked for.
    async setTwin(userId: UserId, key: string, assetId: string): Promise<boolean> {
      const row = await db
        .updateTable('avatars')
        .set({ twinAssetId: assetId, twinKey: key, twinDrawKey: null, twinDrawStatus: null })
        .where('userId', '=', userId)
        .where('twinDrawKey', '=', key)
        .returning('userId')
        .executeTakeFirst();
      return row !== undefined;
    },

    failTwin(userId: UserId, key: string) {
      return failTwin(db, userId, key);
    },

    // Her selfie's twin landed: she stands on it, over a Robes model she chose (the selfie wins).
    async standOnTwin(userId: UserId): Promise<void> {
      await db
        .updateTable('profiles')
        .set({ modelPreset: null })
        .where('id', '=', userId)
        .execute();
    },

    // The close-up a twin started early is drawn from: hers, a headshot, and how its render stands.
    closeUp(userId: UserId, assetId: string) {
      return db
        .selectFrom('assets')
        .select(['status'])
        .where('userId', '=', userId)
        .where('id', '=', assetId)
        .where('kind', '=', 'headshot')
        .executeTakeFirst();
    },

    // How her colour read of that close-up ended: an early twin is kept only once the read has
    // taken the photo as hers ('read'); no face, a failed read or a lost job is 'refused'.
    async colourRead(userId: UserId, jobId: string): Promise<'reading' | 'read' | 'refused'> {
      const job = await db
        .selectFrom('generationJobs')
        .select([
          'status',
          sql<boolean>`coalesce((output ->> 'noSubject')::boolean, false)`.as('noSubject'),
        ])
        .where('userId', '=', userId)
        .where('id', '=', jobId)
        .where('kind', '=', 'stylenotes_analyse')
        .executeTakeFirst();
      if (!job) return 'refused';
      if (job.status === 'queued' || job.status === 'running') return 'reading';
      return job.status === 'succeeded' && !job.noSubject ? 'read' : 'refused';
    },
  };
}
