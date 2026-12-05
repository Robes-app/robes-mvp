import { SHOP_RESULTS_MAX, shopPicture } from '@robes/core/shop';
import { z } from 'zod';
import { LEGACY_CATEGORY, type PieceImage } from './wardrobe';

// The Shop (look prompt PRD H): she types what she is looking for, and the answer is pieces she
// can buy, held to her investment level, the brands she named first.
export const SHOP_QUERY_MIN = 2;
export const SHOP_QUERY_MAX = 120;
export const ShopSearchInput = z.object({
  q: z.string().trim().min(SHOP_QUERY_MIN).max(SHOP_QUERY_MAX),
});
export type ShopSearchInput = z.infer<typeof ShopSearchInput>;

const https = z.url({ protocol: /^https$/ }).max(2048);

// The catalogue's picture of a piece from the Shop, as a look's proposal carries it: an https
// address on the catalogue's own CDN, the one origin the web's img-src allows. Anything else reads
// as no picture, never as a failure, so a stored row is never lost over its picture.
export const ShopPicture = https
  .refine((url) => shopPicture(url) !== null)
  .nullable()
  .optional()
  .catch(null);

// That picture in the shape every piece thumbnail draws (`pieceSources` / `pieceSource`): shown
// whole on white, as a cutout is. It is no asset of hers: the id is the nil one and nothing reads
// it, there are no renditions, and Robes holds no copy.
export function shopPictureImage(picture: string | null | undefined): PieceImage | null {
  return picture
    ? {
        assetId: '00000000-0000-0000-0000-000000000000',
        status: 'ready',
        width: null,
        height: null,
        blurhash: null,
        renditions: [],
        cutout: picture,
      }
    : null;
}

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

// One Shop piece by its catalogue id: its page reads it again, so the price and link are today's.
export const ShopProductParams = z.object({ id: ShopItem.shape.id });
export type ShopProductParams = z.infer<typeof ShopProductParams>;

export const ShopResults = z.object({ items: z.array(ShopItem).max(SHOP_RESULTS_MAX) });
export type ShopResults = z.infer<typeof ShopResults>;

// The heart on a Shop piece: only which piece. Everything else about it is read again from the
// catalogue by the server.
export const ShopWishInput = z.object({ productId: ShopItem.shape.id });
export type ShopWishInput = z.infer<typeof ShopWishInput>;
