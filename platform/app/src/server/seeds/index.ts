import 'server-only';
import type { SeedDrop, SeedImage } from '@robes/contracts';
import { currencyOf } from '@robes/core/country';
import { frameKey, proposalOf } from '@robes/core/looks';
import { seedOffer, seedPricePoint, seedStates, seedUrl } from '@robes/core/seeds';
import { marketFor, pricePoint, type ShopMarket } from '@robes/core/shop';
import type { SeedLanding, SeedPicture, UserId } from '@robes/db';
import { repos } from '../db';
import { env } from '../env';
import { todayIn } from '../plan';
import { XMAS_2026 } from './xmas-2026';

// Every drop there has been. A drop's file stays after it ends: it is what retires its looks.
export const DROPS: readonly SeedDrop[] = [XMAS_2026];

// A drop's looks as her account holds them: each piece a proposal priced in her currency.
// A rendered picture in the shared catalog, as her asset row records it.
function pictureOf(base: string, image: SeedImage): SeedPicture {
  return {
    catalogBase: base,
    width: image.width,
    height: image.height,
    blurhash: image.blurhash,
    renditions: {
      v: 1,
      master: { width: image.width, height: image.height },
      widths: image.widths,
    },
  };
}

// A piece found in the catalogue shows her own shop's Channel3 link and price in her market
// (`seedOffer`); else the drop's own UK or Irish link and price.
export function landingsOf(drop: SeedDrop, market: ShopMarket): SeedLanding[] {
  const { currency } = market;
  return drop.looks.map((look) => {
    // Spread: stored as a plain record (SeedLanding), as the generator's are.
    const proposals = look.pieces.map((p) => {
      const offer = seedOffer(p.offers, market);
      return {
        ...proposalOf({
          name: p.name,
          category: p.category,
          brand: p.brand,
          pricePoint: offer
            ? pricePoint(Math.round(offer.price), offer.currency)
            : seedPricePoint(p.prices, currency),
          role: p.role,
          url: offer?.url ?? seedUrl(p.urls, currency),
          picture: p.picture,
        }),
      };
    });
    const base = `catalog/seeds/${drop.seedId}/${look.lookId}`;
    const stills: Record<string, SeedPicture> = {};
    look.pieces.forEach((p, i) => {
      const key = proposals[i]?.key;
      if (p.image && key) stills[key] = pictureOf(`${base}-${i + 1}`, p.image);
    });
    return {
      lookId: look.lookId,
      name: look.name,
      tags: look.tags,
      seasons: look.seasons,
      image: look.image ? pictureOf(base, look.image) : null,
      stills,
      // The picture was made for exactly these pieces: a change she makes later marks it stale.
      frameKey: frameKey([], proposals, {}),
      proposals,
    };
  });
}

// Run before her looks are read: lands each live drop she has not had, and takes away the unsaved
// looks of every drop that has ended (in her calendar). Quiet when there is nothing to do.
export async function landSeeds(
  userId: UserId,
  now = new Date(),
  drops: readonly SeedDrop[] = DROPS,
): Promise<void> {
  if (env.SEEDS_OFF !== undefined) return;
  const profile = await repos.profiles.get(userId);
  if (!profile) return;
  const { live, ended } = seedStates(drops, todayIn(profile.timezone, now));
  if (ended.length) await repos.seeds.retire(userId, ended);
  if (!live.length) return;
  const had = await repos.seeds.had(userId);
  for (const drop of drops) {
    if (!live.includes(drop.seedId) || had.has(drop.seedId)) continue;
    await repos.seeds.land(
      userId,
      drop.seedId,
      landingsOf(drop, marketFor(currencyOf(profile), profile.timezone)),
    );
  }
}
