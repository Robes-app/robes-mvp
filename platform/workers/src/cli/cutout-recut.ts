import { cutoutCall } from '@robes/core/cutout';
import { type CutoutOutcome, recutAsset } from '@robes/media/process';
import { workerContext } from '../context';

// `pnpm --filter @robes/workers cutout:recut`: every stored cutout made again (1 Dec 2026: a
// resized mask read as one channel when it was three cut every piece into stripes). Free: the
// masks are her phone's. Each lift lives 30 days beside its original, so this must run before
// the oldest (23 Nov) expires; a piece past that keeps its rectangle.
//
// With no flags it only counts. Nothing is cut and nothing is written.
//
//   --run          cut each piece again, or show its rectangle where it can't be
//   --limit=<n>    stop after this many pieces (a first small batch to look at)
//
// The CDN keeps a cutout's address for up to a year: after a run, invalidate
// /media/*/cutout.webp on the production media distribution (docs/runbooks/piece-cutouts.md).
const flags = new Map(
  process.argv.slice(2).flatMap((a) => {
    const m = /^--(run|limit)(?:=(.+))?$/.exec(a);
    if (!m?.[1]) throw new Error(`unknown argument: ${a}`);
    return [[m[1], m[2] ?? ''] as const];
  }),
);
const limit = flags.has('limit') ? Number(flags.get('limit')) : undefined;
if (limit !== undefined && (!Number.isInteger(limit) || limit <= 0)) {
  throw new Error('--limit must be a whole number above 0');
}
const PAGE = 200;

const ctx = await workerContext();
try {
  const storage = ctx.storage;
  if (!storage) throw new Error('MEDIA_BUCKET is required');
  const deps = {
    storage,
    assets: ctx.system.assets,
    onCutout: async ({ userId, outcome }: { userId: string; outcome: CutoutOutcome }) => {
      await ctx.system.ledger.record({ ...cutoutCall(outcome), userId, jobId: outcome.jobId });
    },
  };
  const tally = { seen: 0, recut: 0, cleared: 0, skipped: 0 };
  const reasons: Record<string, number> = {};
  let after: string | null = null;
  for (;;) {
    const page = await ctx.system.assets.listCutouts(after, PAGE);
    if (page.length === 0) break;
    for (const assetId of page) {
      if (limit !== undefined && tally.seen >= limit) break;
      tally.seen += 1;
      if (!flags.has('run')) continue;
      const result = await recutAsset(deps, assetId);
      tally[result.status] += 1;
      if (result.status === 'cleared' && result.outcome.status === 'fallback') {
        reasons[result.outcome.reason] = (reasons[result.outcome.reason] ?? 0) + 1;
      }
    }
    if (limit !== undefined && tally.seen >= limit) break;
    after = page[page.length - 1] as string;
  }
  ctx.logger.info({ ...tally, reasons, run: flags.has('run') }, 'cutout_recut');
} finally {
  await ctx.close();
}
