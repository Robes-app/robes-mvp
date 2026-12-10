import { AiError, type AiProvider, type Usage } from '@robes/ai';
import {
  type Ask,
  buildSystem,
  buildUser,
  type DayContext,
  type DayPlace,
  FALLBACK_PIECE,
  FEATURE,
  type FrameSetting,
  lookChecks,
  MAX_OUTPUT_TOKENS,
  type Mode,
  normalisePieces,
  Output,
  occasionOf,
  placeLine,
  type RecentSet,
  type Refine,
  type Steer,
  type StoredPiece,
  sceneOf,
  VERSION,
  type WantedPiece,
  wantedByLabel,
} from '@robes/ai/prompts/style-piece';
import { KeyPieceJobInput, LEGACY_CATEGORY, wishRow } from '@robes/contracts';
import { LANDSCAPES, type PlaceRead, readPlace } from '@robes/core/landscape';
import {
  askDate,
  BALANCES,
  frameKey,
  type LookRole,
  newProposalKey,
  noteShort,
  oneOfEach,
  robesLookName,
} from '@robes/core/looks';
import type { SuggestedSpec, SystemRepositories, UserId } from '@robes/db';
import type { MediaStorage } from '@robes/media/storage';
import { z } from 'zod';
import { pieceReference, proposalReference } from '../piece-photo';
import { JobError, type JobHandler } from '../runtime';
import type { Found, ShopFinder, ShopFor } from '../shop/find';
import {
  type DayForecastFor,
  type DestinationWeatherFor,
  type PlacesFor,
  placeIsWide,
} from '../weather';
import { drawSuggestedFrame, type FrameRackPiece, modelReference } from './look-frame';

export interface StylePieceDeps {
  ai: AiProvider;
  storage: Pick<MediaStorage, 'getObject' | 'putObject'>;
  styling: SystemRepositories['styling'];
  // Look states: the suggested looks a generation mints (absent where a runtime doesn't mint).
  suggested?: Pick<
    SystemRepositories['suggested'],
    'mintSet' | 'rewrite' | 'look' | 'setFrame' | 'failFrame'
  >;
  cells?: Pick<SystemRepositories['modelRender'], 'cell'> &
    Partial<Pick<SystemRepositories['modelRender'], 'model'>>;
  ledger: Pick<SystemRepositories['ledger'], 'record'>;
  forecast?: DayForecastFor;
  // The weather at a place she names in her ask (absent: her own weather only).
  destination?: DestinationWeatherFor;
  // The place search, to tell a country or region on the chip from a city (absent: read as a point).
  places?: PlacesFor;
  // Generated frames are stored as uploads; AWS renders them from the S3 event, dev renders here.
  onGenerated?(key: string): Promise<void>;
  // The Shop's catalogue (absent, or its flag off: a new piece stays as Robes wrote it).
  shop?: ShopFinder;
  now?: () => Date;
}

// The API contract is the job input; the worker re-parses it (never trusts the row).
export const StylePieceInput = KeyPieceJobInput;

// Three ways, as /api/style has always answered.
const WAYS = 3;

const ROLE_OF: Record<string, LookRole> = {
  'The Canvas': 'canvas',
  'The Anchor': 'anchor',
  'The Texture': 'texture',
  'The Exclamation Point': 'exclamation',
};

const LANDSCAPE_KEYS = LANDSCAPES.map((l) => l.key) as [
  PlaceRead['landscapes'][number],
  ...PlaceRead['landscapes'],
];

// The set's record (the generation), read back on ↻ and by the deck.
export const StoredSet = z.object({
  set: z.literal(true),
  mode: z.enum(['piece', 'prompt']),
  anchor: z.discriminatedUnion('type', [
    z.object({ type: z.literal('piece'), pieceId: z.uuid(), label: z.string() }),
    z.object({ type: z.literal('text'), label: z.string() }),
  ]),
  prompt: z.string().nullable(),
  dateHint: z.string().nullable(),
  day: z
    .object({
      dayLabel: z.string().nullable(),
      city: z.string().nullable(),
      month: z.string().nullable(),
      tempRange: z.string().nullable(),
      condition: z.string().nullable(),
      // The place her words named, so ↻ dresses the same place (style-piece v5).
      place: z
        .object({
          read: z.object({
            landscapes: z.array(z.enum(LANDSCAPE_KEYS)).max(2),
            activity: z.string().nullable(),
            destination: z.string().nullable(),
            named: z.boolean(),
          }),
          there: z
            .object({
              place: z.string(),
              tempRange: z.string().nullable(),
              condition: z.string().nullable(),
              seasonal: z.boolean(),
            })
            .nullable(),
        })
        .nullable()
        .optional()
        .catch(null),
    })
    .nullable(),
  fallback: z.boolean(),
  wearer: z.enum(['woman', 'man']),
  ways: z.array(
    z.looseObject({ eyebrow: z.string(), title: z.string(), scene: z.string().default('') }),
  ),
  // Where she said the pieces come from; ↻ on one of the set's looks honours it again.
  balance: z.enum(BALANCES).nullable().optional(),
  balanceNote: z.string().nullable().optional(),
  // The pieces she chose to build the day around (design 3k's hanger); ↻ keeps them.
  around: z
    .array(z.object({ pieceId: z.uuid(), label: z.string() }))
    .optional()
    .catch(undefined),
  // Made as her draft (Describe on Home): its picture stands on her model in the studio.
  draft: z.boolean().optional().catch(undefined),
  // The piece of hers, or the wish, a draft started from (Style a piece): the look's anchor; ↻
  // keeps it.
  key: z
    .object({ pieceId: z.uuid().optional(), wishId: z.uuid().optional(), label: z.string() })
    .optional()
    .catch(undefined),
});

// Where a set's look is drawn (style-piece v8): her draft, or a look made as one, on her model in
// the studio (design 1b); a suggestion in its scene.
export function frameSetting(
  status: string,
  set: Pick<z.infer<typeof StoredSet>, 'draft'> | null,
): FrameSetting {
  return status === 'draft' || set?.draft === true ? 'studio' : 'scene';
}

// The sets Robes already made her, read back as titles and piece names (ALREADY SHOWN).
const RecentRow = z.object({
  prompt: z.string().nullable().catch(null),
  anchor: z.object({ label: z.string() }).optional().catch(undefined),
  ways: z
    .array(
      z.object({
        title: z.string().catch(''),
        pieces: z.array(z.object({ name: z.string().catch('') })).catch([]),
      }),
    )
    .catch([]),
});
export function recentFrom(rows: readonly unknown[]): RecentSet[] {
  return rows.flatMap((data) => {
    const r = RecentRow.safeParse(data);
    if (!r.success) return [];
    return [
      {
        prompt: r.data.prompt ?? r.data.anchor?.label ?? null,
        ways: r.data.ways.map((w) => ({ title: w.title, pieces: w.pieces.map((p) => p.name) })),
      },
    ];
  });
}

function localToday(now: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Dublin' }).format(now);
  }
}

const fmt = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

// The rack a set's frame shows, as the API computes it from the stored look, with her picture note
// (D21) when the look carries one.
const specKey = (spec: SuggestedSpec, pictureNote?: string | null) =>
  frameKey(
    spec.pieces.map((p) => p.pieceId),
    spec.proposals.map((p) => ({ name: String(p.name ?? ''), brand: String(p.brand ?? '') })),
    {},
    pictureNote,
  );

// The wish a draft is styled around, as the styling repo loads it (its category as stored).
type AnchorWish = Omit<Parameters<typeof wishRow>[0], 'category'> & { category: string };
const category = LEGACY_CATEGORY.catch('Other');

// The wish on the rack as the look's anchor: the model's own row for it (its wish, or its exact
// label), else the wish as her wishlist has it, first. Only one row carries the anchor.
export function holdWish(proposals: Record<string, unknown>[], wish: AnchorWish): void {
  const label = wish.label.trim().toLowerCase();
  const at = proposals.findIndex(
    (p) =>
      p.wishlistItemId === wish.id ||
      String(p.name ?? '')
        .trim()
        .toLowerCase() === label,
  );
  const made = wishRow(
    { ...wish, category: category.parse(wish.category) },
    newProposalKey(),
  ).proposal;
  if (!made) return;
  const row = { ...made, role: 'anchor', anchor: true };
  if (at < 0) {
    proposals.unshift(row);
    return;
  }
  const [found] = proposals.splice(at, 1);
  proposals.unshift({ ...row, key: found?.key ?? row.key, role: found?.role ?? 'anchor' });
}

// A new piece once the Shop's catalogue has answered: found, it carries the real piece's name,
// brand, shop, price and page.
export type ShopPiece = StoredPiece & { url?: string; picture?: string };

// With Shop on (`mix`, `new`), every new piece Robes proposed is looked for in the catalogue
// (look prompt PRD S5), all the ways at once. A piece she owns or one from her wishlist is left
// alone, and so is one the catalogue has no match for: it stays a piece to find.
export async function shopPieces(
  ways: readonly StoredPiece[][],
  her: ShopFor,
  balance: string | null | undefined,
  find: ShopFinder,
): Promise<ShopPiece[][]> {
  if (balance !== 'mix' && balance !== 'new') return ways.map((w) => [...w]);
  const wanted = ways.flatMap((pieces, w) =>
    pieces.flatMap((p, i) => (p.pieceId || p.wishlistItemId ? [] : [{ w, i, piece: p }])),
  );
  const found = await find(
    her,
    wanted.map(({ piece }) => piece),
  );
  const byPlace = new Map<string, Found>();
  wanted.forEach(({ w, i }, n) => {
    const hit = found[n];
    if (hit) byPlace.set(`${w}:${i}`, hit);
  });
  return ways.map((pieces, w) =>
    pieces.map((p, i): ShopPiece => {
      const hit = byPlace.get(`${w}:${i}`);
      return hit ? { ...p, ...hit } : p;
    }),
  );
}

// A way's pieces, each once and one per single slot (`oneOfEach`): two proposals naming the same
// piece, or the Shop's finder turning two into one product, never put it on the look twice
// (tester, 1 Dec). Her pieces are read by the category her wardrobe stores for them.
export function oneOfEachPiece<P extends ShopPiece>(
  pieces: readonly P[],
  closet: readonly { id: string; category?: string | null }[],
): P[] {
  return oneOfEach(pieces, (p) => ({
    pieceId: p.pieceId,
    name: p.name,
    category: (p.pieceId ? closet.find((c) => c.id === p.pieceId)?.category : null) ?? p.category,
    brand: p.brand,
    url: p.url ?? null,
    wishlistItemId: p.wishlistItemId ?? null,
  }));
}

// A suggested look from one way (legacy _lkSuggSpec): her pieces with their roles, the anchor
// always on the rack, the rest proposals; the scene line is the note under the frame.
export function specFromWay(
  way: { title: string; scene: string; pieces: ShopPiece[] },
  setIndex: number,
  o: {
    anchorPieceId: string | null;
    dateHint: string | null;
    aroundIds?: readonly string[];
    // The wish a draft was started from: on the rack as the anchor, whether or not the model
    // listed it (matched by its exact label, else added from her wishlist).
    anchorWish?: AnchorWish | null;
  },
): SuggestedSpec {
  const pieces: SuggestedSpec['pieces'][number][] = [];
  const proposals: Record<string, unknown>[] = [];
  for (const p of way.pieces) {
    const role = p.role ? (ROLE_OF[p.role] ?? null) : null;
    if (p.pieceId) {
      if (!pieces.some((x) => x.pieceId === p.pieceId)) pieces.push({ pieceId: p.pieceId, role });
      continue;
    }
    proposals.push({
      key: newProposalKey(),
      name: p.name,
      category: p.category,
      color: p.color,
      brand: p.brand,
      retailerHint: p.retailerHint,
      pricePoint: p.pricePoint,
      ...(p.url ? { url: p.url } : {}),
      ...(p.picture ? { picture: p.picture } : {}),
      role: role ?? 'canvas',
      // A piece from her wishlist (Shop on, v7) is already hers to find.
      wishlisted: Boolean(p.wishlistItemId),
      wishlistItemId: p.wishlistItemId ?? null,
    });
  }
  if (o.anchorPieceId && !pieces.some((x) => x.pieceId === o.anchorPieceId)) {
    pieces.unshift({ pieceId: o.anchorPieceId, role: 'anchor' });
  }
  // A piece she chose to build around is on the rack whether or not the model named it.
  for (const id of o.aroundIds ?? []) {
    if (!pieces.some((x) => x.pieceId === id)) pieces.push({ pieceId: id, role: null });
  }
  if (o.anchorWish) holdWish(proposals, o.anchorWish);
  return {
    setIndex,
    // Short enough to read whole on a Lookbook tile (Annie, 3 Dec).
    name: robesLookName(way.title) || 'A look',
    note: noteShort(way.scene) || null,
    pieces,
    // The wish held as the anchor keeps its slot over a proposal the model listed beside it.
    proposals: oneOfEach(proposals, (p) => ({
      pieceId: null,
      name: String(p.name ?? ''),
      category: String(p.category ?? ''),
      brand: String(p.brand ?? ''),
      url: typeof p.url === 'string' ? p.url : null,
      wishlistItemId: typeof p.wishlistItemId === 'string' ? p.wishlistItemId : null,
      anchor: p.anchor === true,
    })),
    anchorPieceId: o.anchorPieceId,
    dateHint: o.dateHint,
  };
}

// Her balance answer is auditable on the ledger row (legacy 62b3d35): what she asked for, how
// many earlier sets rode along as ALREADY SHOWN, and owned/total per way — the read that says
// whether "suggest new pieces" was honoured. Counts and one enum; her own words never land here,
// only the fact that she wrote some ('words').
// The place read rides beside it in Robes' own vocabulary only: which landscapes fired and which
// weather the look was dressed for (there / season / home / today), never the place she wrote.
function askDetail(steer: Steer, day: DayContext | null = null): Record<string, unknown> {
  const balance = steer.balance ?? (steer.balanceNote?.trim() ? 'words' : null);
  const shown = steer.recent?.length ?? 0;
  const line = day?.place ? placeLine(day) : null;
  const place = line ? { landscapes: day?.place?.read.landscapes ?? [], wx: line.rung } : null;
  return {
    ...(balance ? { balance } : {}),
    ...(shown ? { shown } : {}),
    ...(place && (place.landscapes.length || place.wx !== 'today') ? { place } : {}),
  };
}

// With Shop on (`mix`), a proposal that names a piece on her wishlist by its exact label is that
// wish (v7): the look's row reads Wishlist and Save never files it twice.
function markWants(
  pieces: StoredPiece[],
  ctx: { wishes?: readonly WantedPiece[] },
  steer: Steer,
): StoredPiece[] {
  if (steer.balance !== 'mix' || !ctx.wishes?.length) return pieces;
  return pieces.map((p) => {
    if (p.pieceId) return p;
    const wish = wantedByLabel(p.name, ctx.wishes);
    return wish ? { ...p, wishlistItemId: wish.id } : p;
  });
}

// Counted and checked on the pieces as they will be stored, so the row says what she was actually
// shown: owned/total per way, and what code can check of each look (`lookChecks`).
function audit(
  ways: readonly { pieces: Parameters<typeof normalisePieces>[0] }[],
  ctx: { closet: Parameters<typeof normalisePieces>[1]; wishes?: readonly WantedPiece[] },
  steer: Steer,
): Record<string, unknown> {
  const looks = ways.map((w) => markWants(normalisePieces(w.pieces, ctx.closet), ctx, steer));
  const checks = looks.map((pieces) => lookChecks(pieces, ctx.closet, steer.balance));
  return {
    owned_of_total: looks
      .map((pieces) => `${pieces.filter((p) => p.pieceId).length}/${pieces.length}`)
      .join(' '),
    // One look is the prompt's own answer; a set of three keeps its counts per way above.
    ...(checks.length === 1 ? { checks: checks[0] } : {}),
  };
}

// Style a piece, or dress a day, three ways (legacy /api/style): the looks as text first, minted
// as suggested looks for the keep-or-pass deck, then the first frame. ↻ re-writes one look.
export function createStylePieceHandler(deps: StylePieceDeps): JobHandler {
  async function record(
    ctx: { jobId: string; userId: string },
    usage: Usage | undefined,
    status: 'ok' | 'error' | 'timeout',
    detail: Record<string, unknown> = {},
    kept: { prompt?: string; response?: unknown } = {},
  ) {
    if (usage)
      await deps.ledger.record({
        ...usage,
        jobId: ctx.jobId,
        userId: ctx.userId,
        feature: FEATURE,
        status,
        ...kept,
        ...(Object.keys(detail).length ? { detail } : {}),
      });
  }

  async function generate(
    ctx: Parameters<JobHandler['run']>[0],
    system: string,
    user: string,
    photo: Uint8Array | null,
    detail: Record<string, unknown> = {},
    // Only its own answer can say how many pieces of hers each way used.
    auditOf?: (out: z.infer<typeof Output>) => Record<string, unknown>,
  ) {
    try {
      const text = await deps.ai.generateJson({
        feature: FEATURE,
        capability: 'text.fast',
        system,
        user,
        ...(photo ? { images: [{ mimeType: 'image/jpeg' as const, data: photo }] } : {}),
        schema: Output,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        signal: ctx.signal,
      });
      // What Robes asked and its answer are kept 30 days (SEC-82), so a look can be replayed.
      await record(
        ctx,
        text.usage,
        'ok',
        { ...detail, ...auditOf?.(text.data) },
        { prompt: `${system}\n\n${user}`, response: text.data },
      );
      return text.data;
    } catch (err) {
      if (err instanceof AiError) {
        await record(ctx, err.usage, err.code === 'timeout' ? 'timeout' : 'error', detail, {
          prompt: `${system}\n\n${user}`,
        });
        if (err.code === 'cancelled') throw err;
        throw new JobError(`ai_${err.code}`);
      }
      throw err;
    }
  }

  async function piecePhoto(userId: UserId, imageAssetId: string | null | undefined) {
    if (!imageAssetId) return null;
    try {
      return await pieceReference(deps.storage, userId, imageAssetId);
    } catch {
      return null;
    }
  }

  // Where her words put the day (style-piece v5): a place she names is read for its own weather.
  async function placeOf(
    prompt: string,
    day: string,
    home: { city: string | null; lat: number | null; lon: number | null },
  ): Promise<DayPlace> {
    const read = readPlace(prompt);
    const there =
      read.destination && deps.destination
        ? await deps.destination({
            name: read.destination,
            date: day,
            home,
            ...(deps.now ? { now: deps.now() } : {}),
          })
        : null;
    // A name the geocoder could not confirm is not a place (Liberty's named places excepted).
    const destination = there ? there.place : read.named ? read.destination : null;
    return { read: { ...read, destination }, there };
  }

  // The place chip (design 3k): where she says she is that day stands in for anything her words
  // name, read for its own weather; her home city on the chip is just home.
  async function chosenPlace(
    chosen: { city: string; country: string | null; lat: number; lon: number },
    prompt: string,
    day: string,
  ): Promise<DayPlace> {
    // A country or region has no one forecast: it is dressed for its climate then (9 Dec 2026).
    const wide = deps.places ? await placeIsWide(deps.places, chosen) : false;
    const forecast =
      deps.forecast && !wide
        ? await deps.forecast({ city: chosen.city, lat: chosen.lat, lon: chosen.lon, date: day })
        : null;
    const place = chosen.country ? `${chosen.city}, ${chosen.country}` : chosen.city;
    return {
      read: { ...readPlace(prompt), destination: chosen.city, named: true },
      there: {
        place,
        tempRange: forecast?.tempRange ?? null,
        condition: forecast?.condition ?? null,
        seasonal: false,
      },
    };
  }

  async function dayContext(
    userId: UserId,
    date: string | undefined,
    prompt: string,
    chosen?: { city: string; country: string | null; lat: number; lon: number },
    weather = true,
  ) {
    const her = await deps.styling.dailyContext(userId);
    const today = localToday(deps.now?.() ?? new Date(), her.timezone);
    const day = askDate(date, today) ?? today;
    const home = { city: her.homeCity, lat: her.homeLat, lon: her.homeLon };
    const away =
      chosen && chosen.city.trim().toLowerCase() !== (her.homeCity ?? '').trim().toLowerCase();
    // The weather left out (design 3k's × on the chip): the day is named, never its forecast.
    const [forecast, place] = await Promise.all([
      deps.forecast && weather ? deps.forecast({ ...home, date: day }) : null,
      away && weather
        ? chosenPlace(chosen, prompt, day)
        : weather
          ? placeOf(prompt, day, home)
          : null,
    ]);
    const ctx: DayContext = {
      // The day is named only when it isn't today (legacy dayLabel).
      dayLabel: day === today ? null : fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }),
      city: forecast?.city ?? her.homeCity,
      month: fmt(day, { month: 'long' }),
      tempRange: forecast?.tempRange ?? null,
      condition: forecast?.condition ?? null,
      place,
    };
    return { day: ctx, dateHint: askDate(date, today) };
  }

  const frameDeps = () => ({
    ai: deps.ai,
    storage: deps.storage,
    styling: deps.styling,
    ...(deps.cells ? { cells: deps.cells } : {}),
    ledger: deps.ledger,
    ...(deps.onGenerated ? { onGenerated: deps.onGenerated } : {}),
  });

  const rackOf = (
    pieces: ShopPiece[],
    closet: {
      id: string;
      imageAssetId?: string | null;
      pictureUrl?: string | null;
      shape?: readonly string[] | null;
      detail?: string | null;
      length?: string | null;
    }[],
    userId: UserId,
  ): Promise<FrameRackPiece[]> =>
    Promise.all(
      pieces.map(async (p) => {
        const hers = p.pieceId ? closet.find((c) => c.id === p.pieceId) : undefined;
        // A Shop find is drawn from the catalogue's picture of it, as Dress your model draws it
        // (testing 2 Dec: a prompt draft wore a burgundy suit for a blue check blazer and brown
        // suede trousers, drawn from the words Robes wrote before the Shop answered).
        const picture = hers ? null : (p.picture ?? null);
        const photo = picture
          ? await proposalReference(deps.storage, userId, {
              assetId: null,
              catalogBase: null,
              picture,
            })
          : null;
        return {
          name: p.name,
          category: p.category,
          color: p.color,
          brand: p.brand,
          imageAssetId: hers?.imageAssetId ?? null,
          // Her piece saved from the Shop: drawn from the catalogue's picture (Annie, 3 Dec).
          picture: hers?.pictureUrl ?? null,
          ...(photo ? { photo } : {}),
          shape: hers?.shape ?? [],
          detail: hers?.detail ?? null,
          length: hers?.length ?? null,
        };
      }),
    );

  // One frame for a set's look; a failed frame never sinks the result (UX-08).
  async function frame(
    ctx: Parameters<JobHandler['run']>[0],
    o: {
      lookId: string;
      setIndex: number;
      wearer: 'woman' | 'man';
      mode: Mode;
      fallback: boolean;
      pieceLabel: string | null;
      piecePhoto: Uint8Array | null;
      // The photo's asset: the rack row of the same piece carries it, never a second copy.
      pieceAssetId: string | null;
      brief: string | null;
      way: { title: string; eyebrow: string; scene: string };
      rack: FrameRackPiece[];
      styleIcons: string[];
      spec: SuggestedSpec;
      // Her note on the picture (D21): a re-dress keeps it.
      pictureNote?: string | null;
      setting: FrameSetting;
    },
  ): Promise<boolean> {
    await deps.styling.trackImage({
      jobId: ctx.jobId,
      userId: ctx.userId,
      idx: o.setIndex,
      role: 'hero',
      assetId: null,
      status: 'pending',
    });
    try {
      const model = await modelReference(frameDeps(), ctx.userId, {
        wearer: o.wearer,
        index: o.setIndex,
      });
      const { spec: _spec, lookId: _lookId, ...draw } = o;
      const assetId = await drawSuggestedFrame(frameDeps(), ctx, {
        ...draw,
        model: model.image,
        face: model.face,
        figure: model.figure,
        capability: 'image.hero',
      });
      // Lands only while the look still wants this rack (she may have changed it meanwhile), and
      // records what the frame stood on (plan 2026-11-05 §2.4).
      await deps.suggested?.setFrame(
        ctx.userId,
        o.lookId,
        specKey(o.spec, o.pictureNote),
        assetId,
        model.on,
        model.cellId,
      );
      await deps.styling.trackImage({
        jobId: ctx.jobId,
        userId: ctx.userId,
        idx: o.setIndex,
        role: 'hero',
        assetId,
        status: 'ready',
      });
      await ctx.writeStage('images', { images: [{ idx: o.setIndex, status: 'ready', assetId }] });
      return true;
    } catch (err) {
      // The claim goes back either way, so she can ask for the frame again.
      await deps.suggested
        ?.failFrame(ctx.userId, o.lookId, specKey(o.spec, o.pictureNote))
        .catch(() => undefined);
      if (ctx.signal.aborted) throw err;
      await deps.styling.trackImage({
        jobId: ctx.jobId,
        userId: ctx.userId,
        idx: o.setIndex,
        role: 'hero',
        assetId: null,
        status: 'failed',
      });
      await ctx.writeStage('images', {
        images: [{ idx: o.setIndex, status: 'failed', assetId: null }],
      });
      return false;
    }
  }

  return {
    budgetMs: 180_000,
    async run(ctx) {
      const parsed = StylePieceInput.safeParse(ctx.input);
      if (!parsed.success) throw new JobError('invalid_input');
      const input = parsed.data;
      const [styleCtx, recentRows] = await Promise.all([
        deps.styling.context(ctx.userId),
        deps.styling.recentSets(ctx.userId),
      ]);
      const recent = recentFrom(recentRows);

      // ↻ on one suggested look, or Dress it again on a draft from the prompt box (plan
      // 2026-11-03 D2): re-written in place, then its frame.
      if ('mode' in input && input.mode === 'restyle') {
        if (!deps.suggested) throw new JobError('unsupported');
        const found = await deps.suggested.look(ctx.userId, input.lookId);
        if (!found || !['suggested', 'draft'].includes(found.look.status) || !found.look.setId) {
          throw new JobError('not_found');
        }
        const setRow = await deps.styling.getSet(ctx.userId, found.look.setId);
        const set = StoredSet.safeParse(setRow?.data);
        if (!set.success) throw new JobError('not_found');
        const anchorPiece =
          set.data.anchor.type === 'piece'
            ? await deps.styling.anchorPiece(ctx.userId, set.data.anchor.pieceId)
            : undefined;
        // The piece or wish a draft started from (Style a piece) is held through a re-dress too.
        const keyPiece = set.data.key?.pieceId
          ? await deps.styling.anchorPiece(ctx.userId, set.data.key.pieceId)
          : undefined;
        const keyWish = set.data.key?.wishId
          ? await deps.styling.anchorWish(ctx.userId, set.data.key.wishId)
          : undefined;
        const held = anchorPiece ?? keyPiece;
        const mode: Mode = set.data.mode === 'prompt' ? 'dress-me' : 'piece';
        const ask: Ask =
          mode === 'dress-me'
            ? {
                mode,
                prompt: set.data.prompt ?? set.data.anchor.label,
                day: set.data.day,
                ...(set.data.around?.length ? { around: set.data.around } : {}),
                ...(keyPiece ? { key: { label: keyPiece.label, wearFor: keyPiece.wearFor } } : {}),
                ...(keyWish
                  ? { key: { label: keyWish.label, wish: { brand: keyWish.brand } } }
                  : {}),
              }
            : {
                mode,
                anchor: anchorPiece
                  ? { type: 'piece', label: anchorPiece.label, wearFor: anchorPiece.wearFor }
                  : { type: 'text', text: set.data.anchor.label },
              };
        const proposals = z
          .array(z.looseObject({ name: z.string(), category: z.string().default('') }))
          .catch([])
          .parse(found.look.proposals ?? []);
        const others = found.siblings.map((s) => s.name);
        // What she said is not right with it goes in her words; ↻ alone asks for another take.
        const said = input.note?.trim() ?? '';
        const refine: Refine = {
          adjustment: said
            ? said
            : `A different look entirely — change the whole direction, not one piece${held || keyWish ? ', built around the same key piece' : ''}${others.length ? ', unlike the other looks' : ''}.`,
          title: found.look.name,
          pieces: [
            ...found.pieces.map((p) => ({
              name: p.label,
              category: p.category ?? '',
              owned: true,
              keep: p.id === held?.id,
            })),
            ...proposals.map((p) => ({
              name: p.name,
              category: p.category,
              owned: false,
              keep: false,
            })),
          ],
          others,
        };
        const photo = await piecePhoto(ctx.userId, (held ?? keyWish)?.imageAssetId);
        // ↻ honours the answer the set was made with.
        const steer: Steer = {
          balance: set.data.balance ?? null,
          balanceNote: set.data.balanceNote ?? null,
          recent,
        };
        const day = mode === 'dress-me' ? (set.data.day ?? null) : null;
        const out = await generate(
          ctx,
          buildSystem(styleCtx, mode, steer, day?.place?.read ?? null),
          buildUser(ask, { hasPhoto: Boolean(photo), refine }),
          photo,
          askDetail(steer, day),
          (o) => audit(o.ways.slice(0, 1), styleCtx, steer),
        );
        const raw = out.ways[0];
        if (!raw) throw new JobError('ai_invalid_output');
        const written = markWants(normalisePieces(raw.pieces, styleCtx.closet), styleCtx, steer);
        // Restyle it all finds real pieces as a first look does (testing 30 Nov: it did not).
        const [real] = deps.shop
          ? await shopPieces(
              [written],
              { ...styleCtx.shop, gender: styleCtx.gender, brands: styleCtx.styleDna.brands },
              steer.balance,
              deps.shop,
            )
          : [written];
        const way = {
          ...raw,
          scene: sceneOf(raw),
          pieces: oneOfEachPiece(real ?? written, styleCtx.closet),
        };
        const spec = specFromWay(way, found.look.setIndex ?? 0, {
          anchorPieceId: held?.id ?? null,
          anchorWish: keyWish ?? null,
          dateHint: found.look.dateHint,
          // The pieces she chose to build the day around stay on the rack through a re-dress.
          aroundIds: (set.data.around ?? []).map((p) => p.pieceId),
        });
        // A draft is drawn on her model as she opens it, never framed (Annie, 2 Dec: a framed draft
        // drew the waistcoat over the coat, and asked for Dress your model again once saved).
        const onHer = found.look.status === 'draft';
        if (
          !(await deps.suggested.rewrite(
            ctx.userId,
            input.lookId,
            spec,
            onHer ? null : { frameKey: specKey(spec, found.look.pictureNote), jobId: ctx.jobId },
          ))
        ) {
          throw new JobError('not_found');
        }
        await ctx.writeStage('text', { setId: found.look.setId, lookIds: [input.lookId] });
        if (onHer) return { status: 'succeeded' };
        await frame(ctx, {
          lookId: input.lookId,
          setIndex: found.look.setIndex ?? 0,
          wearer: set.data.wearer,
          mode,
          fallback: false,
          pieceLabel: anchorPiece?.label ?? null,
          // A key piece is drawn from its own rack row; only the piece door's photo leads.
          piecePhoto: anchorPiece ? photo : null,
          pieceAssetId: anchorPiece?.imageAssetId ?? null,
          brief: set.data.prompt,
          way,
          rack: await rackOf(way.pieces, styleCtx.closet, ctx.userId),
          styleIcons: styleCtx.styleIcons,
          spec,
          pictureNote: found.look.pictureNote,
          setting: frameSetting(found.look.status, set.data),
        });
        return { status: 'succeeded' };
      }

      // A piece, or her words. From the prompt box (plan 2026-11-03; look prompt PRD D6) her words
      // make ONE look, minted as her draft — for the day when she named one, for no day when she
      // did not; the piece door still deals three suggestions.
      const prompted = 'mode' in input && input.mode === 'prompt';
      const draft = prompted && input.draft === true;
      const count = draft ? 1 : WAYS;
      let mode: Mode = 'piece';
      let ask: Ask;
      let anchor: z.infer<typeof StoredSet>['anchor'];
      let photo: Uint8Array | null = null;
      let photoAssetId: string | null = null;
      let anchorPieceId: string | null = null;
      let day: DayContext | null = null;
      let dateHint: string | null = null;
      let brief: string | null = null;
      let around: { pieceId: string; label: string }[] = [];
      let key: { pieceId?: string; wishId?: string; label: string } | null = null;
      let anchorWish: AnchorWish | null = null;
      const steer: Steer = {
        balance: 'balance' in input ? (input.balance ?? null) : null,
        balanceNote: 'balanceNote' in input ? (input.balanceNote ?? null) : null,
        recent,
      };
      if (prompted) {
        mode = 'dress-me';
        const dated = await dayContext(
          ctx.userId,
          input.date,
          input.prompt,
          input.place,
          input.weather !== false,
        );
        day = dated.day;
        dateHint = dated.dateHint;
        // The pieces she chose: hers, by id (SEC-16); one she has since let go of is left out.
        around = (
          await Promise.all(
            (input.pieceIds ?? []).map((id) => deps.styling.anchorPiece(ctx.userId, id)),
          )
        ).flatMap((p) => (p ? [{ pieceId: p.id, label: p.label }] : []));
        // The piece she started from (Style a piece): hers, by id; its photo rides the styling
        // call, and it is the draft's anchor.
        let keyAsk: { label: string; wearFor?: string[]; wish?: { brand: string | null } } | null =
          null;
        if (input.anchorPieceId) {
          const piece = await deps.styling.anchorPiece(ctx.userId, input.anchorPieceId);
          if (!piece) throw new JobError('not_found');
          photo = await piecePhoto(ctx.userId, piece.imageAssetId);
          photoAssetId = piece.imageAssetId ?? null;
          anchorPieceId = piece.id;
          key = { pieceId: piece.id, label: piece.label };
          keyAsk = { label: piece.label, wearFor: piece.wearFor };
        } else if (input.anchorWishId) {
          // A wish she is thinking of buying (Annie, 24 Nov): hers and still wanted, by id.
          const wish = await deps.styling.anchorWish(ctx.userId, input.anchorWishId);
          if (!wish) throw new JobError('not_found');
          photo = await piecePhoto(ctx.userId, wish.imageAssetId);
          photoAssetId = wish.imageAssetId ?? null;
          anchorWish = wish;
          key = { wishId: wish.id, label: wish.label };
          keyAsk = { label: wish.label, wish: { brand: wish.brand } };
        }
        ask = {
          mode,
          prompt: input.prompt,
          day,
          ...(around.length ? { around: around.map((p) => ({ label: p.label })) } : {}),
          ...(keyAsk ? { key: keyAsk } : {}),
        };
        anchor = { type: 'text', label: input.prompt };
        brief = input.prompt;
      } else if (!('mode' in input)) {
        if (input.anchor.type === 'piece') {
          const piece = await deps.styling.anchorPiece(ctx.userId, input.anchor.pieceId);
          if (!piece) throw new JobError('not_found');
          photo = await piecePhoto(ctx.userId, piece.imageAssetId);
          photoAssetId = piece.imageAssetId ?? null;
          anchorPieceId = piece.id;
          ask = { mode, anchor: { type: 'piece', label: piece.label, wearFor: piece.wearFor } };
          anchor = { type: 'piece', pieceId: piece.id, label: piece.label };
        } else {
          ask = { mode, anchor: { type: 'text', text: input.anchor.text } };
          anchor = { type: 'text', label: input.anchor.text };
        }
        brief = input.occasion ?? null;
      } else {
        throw new JobError('invalid_input');
      }

      const out = await generate(
        ctx,
        // Her words make one look (look prompt PRD D6): one way is asked for, not three.
        buildSystem(styleCtx, mode, steer, day?.place?.read ?? null, { one: draft }),
        // The words typed beside a piece ride the styling call too, not only the picture.
        buildUser(ask, { hasPhoto: Boolean(photo), ...(prompted ? {} : { occasion: brief }) }),
        photo,
        askDetail(steer, day),
        (o) => audit(o.ways.slice(0, count), styleCtx, steer),
      );
      const { fallback } = out;
      // A draft from a piece always holds it: words too vague to style still leave the piece.
      const dropPieces = fallback && !key;
      // Her profile decides the wearer; the model's judgement stands only when it is silent.
      const wearer =
        styleCtx.gender === 'man' || styleCtx.gender === 'woman'
          ? styleCtx.gender
          : (out.wearer ?? 'woman');
      const written = out.ways.slice(0, count).map((w) => ({
        ...w,
        scene: sceneOf(w),
        pieces: markWants(normalisePieces(w.pieces, styleCtx.closet), styleCtx, steer),
      }));
      // Her draft's rows are named while the Shop looks for the real pieces (Annie, 2 Dec: as
      // Find the pieces names its loading rows, Edit look redesign 02).
      const [first] = written;
      if (draft && first && !dropPieces) {
        await ctx.writeStage('text', {
          foundPieces: first.pieces.slice(0, 20).map((p) => ({
            label: p.name.slice(0, 80),
            category: p.category.slice(0, 40),
          })),
        });
      }
      // Real pieces for the new ones, before anything is stored or drawn: the set, the rack and
      // the picture all carry the piece she can buy.
      const real: ShopPiece[][] = deps.shop
        ? await shopPieces(
            written.map((w) => w.pieces),
            { ...styleCtx.shop, gender: styleCtx.gender, brands: styleCtx.styleDna.brands },
            steer.balance,
            deps.shop,
          )
        : written.map((w) => w.pieces);
      const ways = written.map((w, i) => ({
        ...w,
        pieces: oneOfEachPiece(real[i] ?? w.pieces, styleCtx.closet),
      }));
      const label = fallback ? FALLBACK_PIECE : anchor.label;
      const setId = await deps.styling.createSet(ctx.userId, {
        jobId: ctx.jobId,
        title: label,
        subtitle: ways.map((w) => w.title).join(' · '),
        data: {
          set: true,
          mode: prompted ? 'prompt' : 'piece',
          anchor: fallback ? { type: 'text', label } : anchor,
          prompt: prompted ? anchor.label : null,
          dateHint,
          day,
          fallback,
          wearer,
          ways,
          balance: steer.balance,
          balanceNote: steer.balanceNote,
          ...(around.length ? { around } : {}),
          ...(key ? { key } : {}),
          ...(draft ? { draft: true } : {}),
          images: [],
          promptVersion: VERSION,
        },
      });
      const specs = ways.map((w, i) =>
        specFromWay(w, i, {
          anchorPieceId: dropPieces ? null : anchorPieceId,
          dateHint,
          aroundIds: dropPieces ? [] : around.map((p) => p.pieceId),
          anchorWish,
        }),
      );
      // The hero's frame is claimed with the mint, before the set is exposed (no second draw). A
      // draft claims none: her model is dressed in it as it opens, by the same draw as Dress your
      // model, so its one picture is right the first time (Annie, 2 Dec).
      const [heroSpec] = specs;
      const lookIds = deps.suggested
        ? await deps.suggested.mintSet(
            ctx.userId,
            setId,
            specs,
            heroSpec && !draft
              ? { setIndex: 0, frameKey: specKey(heroSpec), jobId: ctx.jobId }
              : undefined,
            { status: draft ? 'draft' : 'suggested' },
          )
        : [];
      // The occasion in her brief, for Robes' one question about the look (F3, F4).
      const occasion = draft ? occasionOf(out) : '';
      await ctx.writeStage('text', {
        setId,
        lookIds,
        fallback,
        wearer,
        ways,
        ...(occasion ? { occasion } : {}),
      });

      // Only the first frame is drawn now; the others when she reaches them (UX-09). A draft's
      // picture is drawn on her model as it opens.
      const [hero] = ways;
      const [heroId] = lookIds;
      if (!hero || !heroSpec || !heroId) return { status: 'partial', artifactId: setId };
      if (draft) return { status: 'succeeded', artifactId: setId };
      const landed = await frame(ctx, {
        lookId: heroId,
        setIndex: 0,
        wearer,
        mode,
        fallback,
        pieceLabel: fallback ? null : anchor.label,
        // A key piece is drawn from its own rack row; only the piece door's photo leads.
        piecePhoto: key ? null : photo,
        pieceAssetId: key ? null : photoAssetId,
        brief,
        way: hero,
        rack: await rackOf(hero.pieces, styleCtx.closet, ctx.userId),
        styleIcons: styleCtx.styleIcons,
        spec: heroSpec,
        setting: draft ? 'studio' : 'scene',
      });
      return { status: landed ? 'succeeded' : 'partial', artifactId: setId };
    },
  };
}
