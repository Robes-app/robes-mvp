import { SHOP_RESULTS_MAX } from '@robes/core/shop';
import { z } from 'zod';
import { LEGACY_CATEGORY } from './wardrobe';

// The Shop (look prompt PRD H): she types what she is looking for, and the answer is pieces she
// can buy, held to her investment level, the brands she named first.
export const SHOP_QUERY_MIN = 2;
export const SHOP_QUERY_MAX = 120;
export const ShopSearchInput = z.object({
  q: z.string().trim().min(SHOP_QUERY_MIN).max(SHOP_QUERY_MAX),
});
export type ShopSearchInput = z.infer<typeof ShopSearchInput>;

const https = z.url({ protocol: /^https$/ }).max(2048);

// One piece to buy. Nothing here is stored: only a piece she hearts or adds to a look is written
// (H11), as a wish or a piece to find. `url` is the shop's page for it and is good for a while,
// not for ever; `image` is the catalogue's own picture, shown from where it stands.
export const ShopItem = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  brand: z.string().max(120).nullable(),
  category: LEGACY_CATEGORY.catch('Other'),
  price: z.number().positive(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  retailer: z.string().min(1).max(120),
  url: https,
  image: https.nullable(),
});
export type ShopItem = z.infer<typeof ShopItem>;

export const ShopResults = z.object({ items: z.array(ShopItem).max(SHOP_RESULTS_MAX) });
export type ShopResults = z.infer<typeof ShopResults>;

// The heart on a Shop piece: only which piece. Everything else about it is read again from the
// catalogue by the server.
export const ShopWishInput = z.object({ productId: ShopItem.shape.id });
export type ShopWishInput = z.infer<typeof ShopWishInput>;
