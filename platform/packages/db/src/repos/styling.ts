import { presenceOf } from '@robes/core/avatar';
import { currencyOf } from '@robes/core/country';
import {
  ageBandLabel,
  factsFor,
  iconTag,
  investmentLabel,
  measurePresenceOf,
} from '@robes/core/style-dna';
import { detailOf, shapeOf } from '@robes/core/taxonomy';
import { drawnLength, pieceLength } from '@robes/core/wardrobe';
import { sql } from 'kysely';
import type { Db } from '../client';
import type { UserId } from '../ids';
import { type MemoryEntry, styleMemoryRepo } from './style-dna';

const IDEA_TTL = sql<Date>`now() + interval '30 days'`;

// A memory row in the shape the prompt block reads (legacy style_dna.memory entries).
function legacyEntry(e: MemoryEntry): Record<string, unknown> {
  const t = e.at.toISOString();
  if (e.kind === 'wear') return { t, k: 'wear', look: e.subject, pieces: e.pieces };
  return {
    t,
    k: e.kind,
    v: e.verdict ?? undefined,
    on: e.subject ?? undefined,
    surface: e.surface ?? undefined,
    text: e.body ?? undefined,
    out: e.pieceOut ?? undefined,
    in: e.pieceIn ?? undefined,
    cat: e.category ?? undefined,
  };
}

// Worker-side access for styling jobs; everything is scoped by the job owner's id (SEC-16).
export function stylingRepo(db: Db) {
  return {
    async context(userId: UserId) {
      const profile = await db
        .selectFrom('profiles')
        .select([
          'firstName',
          'genderIdentity',
          'styleIcons',
          'styleArchetypes',
          'styleBrands',
          'investmentLevel',
          'currency',
          'country',
          'timezone',
          'heightCm',
          'sizeUk',
          sql<number | null>`shoe_uk::float8`.as('shoeUk'),
          'ageBand',
          'bustBand',
          'bustCup',
          'bustCm',
          'waistCm',
          sql<number | null>`chest_cm::float8`.as('chestCm'),
          sql<number | null>`inseam_cm::float8`.as('inseamCm'),
          sql<number | null>`collar_cm::float8`.as('collarCm'),
          sql<number | null>`shoulder_width_cm::float8`.as('shoulderWidthCm'),
        ])
        .where('id', '=', userId)
        .executeTakeFirst();
      const closet = await db
        .selectFrom('wardrobeItems as w')
        .leftJoin('wardrobeItemStats as s', 's.wardrobeItemId', 'w.id')
        .select([
          'w.id',
          'w.label',
          'w.category',
          'w.categoryL2',
          'w.color',
          'w.brand',
          'w.imageAssetId',
          'w.pictureUrl',
          'w.heroPosition',
          'w.seasonBand',
          's.timesWorn',
          // What defines it, as her photo read it (style-piece v11's shapes).
          sql<unknown>`w.item_dna -> 'structural_dna' -> 'silhouette_fit'`.as('shape'),
          // Its one defining detail (wardrobe-analyse v6, or her own words for it).
          sql<unknown>`w.item_dna -> 'structural_dna' -> 'defining_detail'`.as('detail'),
          // Where its hem falls, as she set it (plan 2026-12-08-piece-length).
          'w.categoryL3',
          sql<unknown>`w.item_dna -> 'length_hers'`.as('length'),
          // When it was added: a name's length is trusted only from the 9 Dec read (pieceLength).
          'w.createdAt',
        ])
        .where('w.userId', '=', userId)
        .where('w.deletedAt', 'is', null)
        .where('w.status', '=', 'ready')
        .orderBy('w.heroPosition', 'asc')
        .orderBy('w.createdAt', 'desc')
        .limit(60)
        .execute();
      const dna = await db
        .selectFrom('styleProfiles')
        .select(['colorHarmony', 'silhouetteProportions', 'userOverrides', 'palette', 'briefNotes'])
        .where('userId', '=', userId)
        .executeTakeFirst();
      const [kept, memory] = await Promise.all([
        db
          .selectFrom('styleBriefLines')
          .select(['list', 'text'])
          .where('userId', '=', userId)
          .where('state', '=', 'kept')
          .orderBy('createdAt', 'asc')
          .execute(),
        styleMemoryRepo(db).recent(userId, 60),
      ]);
      const listOf = (name: string) => kept.filter((l) => l.list === name).map((l) => l.text);
      const icons = profile?.styleIcons ?? [];
      const iconTags = Object.fromEntries(
        icons.map((i) => [i, iconTag(i)]).filter(([, t]) => t),
      ) as Record<string, string>;
      const count = await db
        .selectFrom('wardrobeItems')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('userId', '=', userId)
        .where('deletedAt', 'is', null)
        .where('status', '=', 'ready')
        .executeTakeFirst();
      // The pieces she wants (Shop on, plan 2026-11-09 R1): a look may be built around one.
      const wishes = await db
        .selectFrom('wishlistItems')
        .select(['id', 'label', 'category', 'color', 'brand', 'sourceLabel', 'price', 'currency'])
        .where('userId', '=', userId)
        .where('deletedAt', 'is', null)
        .where('promotedItemId', 'is', null)
        .orderBy('createdAt', 'desc')
        .limit(40)
        .execute();
      // Her sizes reach Google Gemini only on her yes to it (`ai_processing`; App Store 5.1.2(i)).
      const sizesRead = await db
        .selectFrom('consents')
        .select('granted')
        .where('userId', '=', userId)
        .where('kind', '=', 'ai_processing')
        .orderBy('createdAt', 'desc')
        .limit(1)
        .executeTakeFirst();
      // Only the facts her rows show reach the prompt: after a switch of gender the other's are
      // kept (switching back finds them) but never style him or her (25 Nov).
      const facts = factsFor(
        {
          heightCm: profile?.heightCm ?? null,
          sizeUk: profile?.sizeUk ?? null,
          shoeUk: profile?.shoeUk ?? null,
          bustBand: profile?.bustBand ?? null,
          bustCup: profile?.bustCup ?? null,
          bustCm: profile?.bustCm ?? null,
          waistCm: profile?.waistCm ?? null,
          chestCm: profile?.chestCm ?? null,
          inseamCm: profile?.inseamCm ?? null,
          collarCm: profile?.collarCm ?? null,
          shoulderWidthCm: profile?.shoulderWidthCm ?? null,
        },
        measurePresenceOf(profile?.genderIdentity),
        sizesRead?.granted === true,
      );
      return {
        styleDna: {
          color_harmony: dna?.colorHarmony ?? null,
          silhouette_proportions: dna?.silhouetteProportions ?? null,
          user_overrides: dna?.userOverrides ?? {},
          // Her colours and prints (avoid is soft, love weighted up).
          palette: dna?.palette ?? {},
          // Her "very me" style types; the prompt block reads them as a register (legacy 2026-09-25),
          // in her wearer's set (v2).
          style_archetypes: profile?.styleArchetypes ?? [],
          presence: profile?.genderIdentity ?? null,
          // Her brief, the memory and Style DNA (legacy 2026-09-30 / 10-07), in the block's shape.
          brief: {
            loves: listOf('loves'),
            avoids: listOf('avoids'),
            rules: listOf('rules'),
            notes: dna?.briefNotes ?? '',
          },
          memory: { entries: memory.map(legacyEntry) },
          brands: profile?.styleBrands ?? [],
          investment: investmentLabel(profile?.investmentLevel),
          facts: {
            height_cm: facts.heightCm,
            size_uk: facts.sizeUk,
            shoe_uk: facts.shoeUk,
            bust_band: facts.bustBand,
            bust_cup: facts.bustCup,
            bust_cm: facts.bustCm,
            waist_cm: facts.waistCm,
            chest_cm: facts.chestCm,
            inseam_cm: facts.inseamCm,
            collar_cm: facts.collarCm,
            shoulder_width_cm: facts.shoulderWidthCm,
            age_band: ageBandLabel(profile?.ageBand),
          },
          icon_tags: iconTags,
        },
        wardrobeCount: Number(count?.n ?? 0),
        firstName: profile?.firstName ?? null,
        gender: presenceOf(profile?.genderIdentity),
        // Where and how dear she shops, for the pieces Robes finds in the Shop's catalogue.
        shop: {
          // Her country's currency until she picks one (home country, 14 Dec).
          currency: profile ? currencyOf(profile) : null,
          timezone: profile?.timezone ?? null,
          investmentLevel: profile?.investmentLevel ?? null,
        },
        styleIcons: profile?.styleIcons ?? [],
        closet: closet.map((c) => ({
          id: c.id,
          label: c.label,
          category: c.category,
          categoryL2: c.categoryL2,
          categoryL3: c.categoryL3,
          color: c.color,
          brand: c.brand,
          imageAssetId: c.imageAssetId,
          // A piece saved from the Shop: the catalogue's picture, drawn before her photo.
          pictureUrl: c.pictureUrl,
          timesWorn: c.timesWorn ?? 0,
          hero: c.heroPosition !== null,
          seasonBand: c.seasonBand,
          shape: shapeOf(c.shape),
          detail: detailOf(c.detail),
          // Where its hem falls, hers or as its name says, in the drawing’s words (avatar v17, style-piece v16).
          length: drawnLength(c, pieceLength(c, c.length)),
        })),
        wishes: wishes.map((w) => ({
          id: w.id,
          label: w.label,
          category: w.category,
          color: w.color,
          brand: w.brand,
          sourceLabel: w.sourceLabel,
          price: w.price === null ? null : Number(w.price),
          currency: w.currency,
        })),
      };
    },

    // The sets Robes made her last, newest first: what a second ask must not repeat.
    async recentSets(userId: UserId, limit = 4) {
      const rows = await db
        .selectFrom('artifacts')
        .select('data')
        .where('userId', '=', userId)
        .where('type', '=', 'idea')
        .where('deletedAt', 'is', null)
        .orderBy('createdAt', 'desc')
        .limit(limit)
        .execute();
      return rows.map((r) => r.data);
    },

    // Her filed model, if she has one: every suggested frame is shot on it (legacy 2026-10-09).
    async modelCellId(userId: UserId): Promise<string | null> {
      const row = await db
        .selectFrom('avatars')
        .select('avatarId')
        .where('userId', '=', userId)
        .executeTakeFirst();
      return row?.avatarId ?? null;
    },

    // A generation's record (the set): kept while any of its suggested looks stands.
    async createSet(
      userId: UserId,
      set: { jobId: string; title: string; subtitle: string; data: Record<string, unknown> },
    ): Promise<string> {
      const row = await db
        .insertInto('artifacts')
        .values({
          userId,
          type: 'idea',
          title: set.title.slice(0, 160),
          subtitle: set.subtitle.slice(0, 240),
          data: JSON.stringify(set.data),
          generationJobId: set.jobId,
          expiresAt: null,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      return row.id;
    },

    getSet(userId: UserId, setId: string) {
      return db
        .selectFrom('artifacts')
        .select(['id', 'title', 'data', 'generationJobId'])
        .where('userId', '=', userId)
        .where('id', '=', setId)
        .where('type', '=', 'idea')
        .executeTakeFirst();
    },

    // The daily styler's view of her: closet by index with ids, heroes and season bands, plus
    // where she is (for the weather) and when (her timezone).
    async dailyContext(userId: UserId) {
      const base = await this.context(userId);
      const [profile, closet] = await Promise.all([
        db
          .selectFrom('profiles')
          .select(['homeCity', 'homeLat', 'homeLon', 'timezone'])
          .where('id', '=', userId)
          .executeTakeFirst(),
        db
          .selectFrom('wardrobeItems as w')
          .leftJoin('wardrobeItemStats as s', 's.wardrobeItemId', 'w.id')
          .select([
            'w.id',
            'w.label',
            'w.category',
            'w.color',
            'w.brand',
            'w.heroPosition',
            'w.seasonBand',
            's.timesWorn',
          ])
          .where('w.userId', '=', userId)
          .where('w.deletedAt', 'is', null)
          .where('w.status', '=', 'ready')
          .orderBy('w.heroPosition', 'asc')
          .orderBy('w.createdAt', 'desc')
          .limit(60)
          .execute(),
      ]);
      return {
        firstName: base.firstName,
        gender: base.gender,
        styleIcons: base.styleIcons,
        styleDna: base.styleDna,
        homeCity: profile?.homeCity ?? null,
        homeLat: profile?.homeLat == null ? null : Number(profile.homeLat),
        homeLon: profile?.homeLon == null ? null : Number(profile.homeLon),
        timezone: profile?.timezone ?? 'Europe/Dublin',
        closet: closet.map((c) => ({
          id: c.id,
          label: c.label,
          category: c.category,
          color: c.color,
          brand: c.brand,
          timesWorn: c.timesWorn ?? 0,
          hero: c.heroPosition !== null,
          seasonBand: c.seasonBand,
        })),
      };
    },

    // A daily look is a draft: kept 30 days unless she names it (legacy "nothing saved until named").
    async createDailyLook(
      userId: UserId,
      look: { jobId: string; title: string; subtitle: string; data: Record<string, unknown> },
    ): Promise<string> {
      const row = await db
        .insertInto('artifacts')
        .values({
          userId,
          type: 'daily_look',
          title: look.title.slice(0, 160),
          subtitle: look.subtitle.slice(0, 240),
          data: JSON.stringify(look.data),
          generationJobId: look.jobId,
          expiresAt: IDEA_TTL,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      return row.id;
    },

    // A trip is hers from the start: saved, never expiring (unlike ideas and daily drafts).
    async createTrip(
      userId: UserId,
      trip: { jobId: string; title: string; subtitle: string; data: Record<string, unknown> },
    ): Promise<string> {
      const row = await db
        .insertInto('artifacts')
        .values({
          userId,
          type: 'travel_edit',
          title: trip.title.slice(0, 160),
          subtitle: trip.subtitle.slice(0, 240),
          data: JSON.stringify(trip.data),
          generationJobId: trip.jobId,
          savedAt: sql`now()`,
          expiresAt: null,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      return row.id;
    },

    // The key piece a look is built around, with what she wears it for: the tags are a styling
    // signal, so they ride into the prompt with the piece's name.
    async anchorPiece(userId: UserId, pieceId: string) {
      const row = await db
        .selectFrom('wardrobeItems')
        .select(['id', 'label', 'imageAssetId'])
        .where('userId', '=', userId)
        .where('id', '=', pieceId)
        .where('deletedAt', 'is', null)
        .executeTakeFirst();
      if (!row) return undefined;
      const tags = await db
        .selectFrom('tagPieces')
        .innerJoin('tags', (j) =>
          j.onRef('tags.id', '=', 'tagPieces.tagId').onRef('tags.userId', '=', 'tagPieces.userId'),
        )
        .select('tags.label')
        .where('tagPieces.userId', '=', userId)
        .where('tagPieces.wardrobeItemId', '=', pieceId)
        .where('tags.kind', '=', 'wear_for')
        .where('tags.deletedAt', 'is', null)
        .orderBy('tags.label')
        .execute();
      return { ...row, wearFor: tags.map((t) => t.label) };
    },

    // A wish she starts a look from (Style a piece on a wish, Annie 24 Nov): hers, still wanted
    // (not deleted, not bought), with what the styling prompt and the look's row need.
    async anchorWish(userId: UserId, wishId: string) {
      const row = await db
        .selectFrom('wishlistItems')
        .select([
          'id',
          'label',
          'category',
          'color',
          'brand',
          'sourceLabel',
          'price',
          'currency',
          'imageAssetId',
        ])
        .where('userId', '=', userId)
        .where('id', '=', wishId)
        .where('deletedAt', 'is', null)
        .where('promotedItemId', 'is', null)
        .executeTakeFirst();
      if (!row) return undefined;
      return { ...row, price: row.price === null ? null : Number(row.price) };
    },

    // A picture drawn for her that landed too late to be used (she deleted her twin, or asked for
    // another meanwhile): marked deleted, and the maintenance sweep deletes its files.
    async discardGenerated(userId: UserId, assetId: string): Promise<void> {
      await db
        .updateTable('assets')
        .set({ status: 'deleted', deletedAt: sql`now()` })
        .where('userId', '=', userId)
        .where('id', '=', assetId)
        .where('kind', '=', 'generated')
        .where('deletedAt', 'is', null)
        .execute();
    },

    async createGeneratedAsset(userId: UserId): Promise<string> {
      const row = await db
        .insertInto('assets')
        .values({ userId, kind: 'generated', contentType: 'image/png', provider: 's3' })
        .returning('id')
        .executeTakeFirstOrThrow();
      return row.id;
    },

    async trackImage(frame: {
      jobId: string;
      userId: UserId;
      idx: number;
      role: 'hero' | 'still';
      assetId: string | null;
      status: 'pending' | 'ready' | 'failed';
    }): Promise<void> {
      await db
        .insertInto('generationAssets')
        .values(frame)
        .onConflict((oc) =>
          oc
            .columns(['jobId', 'idx'])
            .doUpdateSet({ assetId: frame.assetId, status: frame.status }),
        )
        .execute();
    },

    // Robes' unsaved output: expires in 30 days unless she saves it (roadmap M4 task 4).
    async createIdea(
      userId: UserId,
      idea: { jobId: string; title: string; subtitle: string; data: Record<string, unknown> },
    ): Promise<string> {
      const row = await db
        .insertInto('artifacts')
        .values({
          userId,
          type: 'idea',
          title: idea.title.slice(0, 160),
          subtitle: idea.subtitle.slice(0, 240),
          data: JSON.stringify(idea.data),
          generationJobId: idea.jobId,
          expiresAt: IDEA_TTL,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      return row.id;
    },

    async mergeIdeaData(
      userId: UserId,
      ideaId: string,
      patch: Record<string, unknown>,
    ): Promise<void> {
      await db
        .updateTable('artifacts')
        .set({ data: sql`data || ${JSON.stringify(patch)}::jsonb` })
        .where('userId', '=', userId)
        .where('id', '=', ideaId)
        .execute();
    },
  };
}
