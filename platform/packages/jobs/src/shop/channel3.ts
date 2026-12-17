import { brandKey, type ShopCategory, type ShopMarket, shopPicture } from '@robes/core/shop';
import { categoryFromWords } from '@robes/core/taxonomy';
import { z } from 'zod';

// Channel3's product catalogue (docs.trychannel3.com), read over plain HTTPS: POST /v1/search for
// her words, GET /v1/brands/search to turn a brand she named into the catalogue's id. Robes sends
// her words, the wearer the pieces are for, a price ceiling and her market; never who she is (no
// x-user-id). Used by the Shop's search in the web tier and by the styling jobs, which find a real
// piece for each one Robes proposes (./find). Every offer link it returns is the shop's page through Channel3's own redirect.

const BASE = 'https://api.trychannel3.com';
const TIMEOUT_MS = 8000;
const BRANDS_ASKED = 12;

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const Offer = z.object({
  url: z.string(),
  domain: z.string(),
  price: z.object({ price: z.number(), currency: z.string() }),
  availability: z.string().optional(),
});
const Product = z.object({
  id: z.string(),
  title: z.string(),
  brands: z.array(z.object({ name: z.string() })).nullish(),
  images: z
    .array(
      z.object({
        url: z.string(),
        cleaned_url: z.string().nullish(),
        is_main_image: z.boolean().nullish(),
        shot_type: z.string().nullish(),
      }),
    )
    .nullish(),
  sticker_url: z.string().nullish(),
  category: z
    .object({ title: z.string(), path: z.array(z.object({ title: z.string() })).nullish() })
    .nullish(),
  offers: z.array(Offer).nullish(),
});
// One unreadable product is left out; the rest of the page stands.
const SearchPage = z.object({ products: z.array(z.unknown()) });
const BrandPage = z.object({ brands: z.array(z.object({ id: z.string(), name: z.string() })) });

export interface CatalogueItem {
  id: string;
  name: string;
  brand: string | null;
  category: ShopCategory;
  price: number;
  currency: string;
  retailer: string;
  // The offer's shop (its domain, as the catalogue gives it): which shop the link lands on.
  domain: string;
  url: string;
  image: string | null;
}

export interface CatalogueSearch {
  q: string;
  market: ShopMarket;
  maxPrice: number;
  gender: 'female' | 'male' | null;
  brandIds?: readonly string[];
  limit: number;
}

const httpsOnly = (url: string | null | undefined): string | null => {
  if (!url) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
};
// The picture of a piece is the piece alone wherever the catalogue has one, never a model
// wearing it (testing 30 Nov: rack thumbnails were catalogue models). In order: its sticker (the
// product cut out, on four in five pieces), a background-removed shot, a flat lay or hero shot,
// and only then the catalogue's main image, which is on a model about half the time.
const ALONE = ['flat_lay', 'hero', 'angle_view', 'packaging'];
function pictureFor(p: z.infer<typeof Product>): string | null {
  const images = p.images ?? [];
  const main = images.find((i) => i.is_main_image) ?? images[0];
  const candidates = [
    p.sticker_url,
    main?.cleaned_url,
    images.find((i) => i.cleaned_url)?.cleaned_url,
    ...ALONE.map((shot) => images.find((i) => i.shot_type === shot)?.url),
    main?.url,
  ];
  for (const url of candidates) {
    const picture = shopPicture(url);
    if (picture) return picture;
  }
  return null;
}

// The shop as she reads it: its address without the storefront's prefix ("shop.mango.com" is
// "mango.com").
export const retailerOf = (domain: string): string =>
  domain
    .trim()
    .toLowerCase()
    .replace(/^(www\d?|shop|eu|euro|uk|ie|us|de|fr|es|it|nl|au)\./, '');

// Channel3 files products under a retail taxonomy ("Apparel & Accessories › Clothing › Pants ›
// Jeans"); these words in a level's title name one of our categories, the first rule that matches.
const CATEGORY_WORDS: readonly [RegExp, ShopCategory][] = [
  [/swim|bikini/, 'Swimwear'],
  [/bag|wallet|purse|backpack|tote|clutch|luggage/, 'Bags'],
  [/shoe|boot|sneaker|trainer|sandal|heel|loafer|slipper|footwear|pump|flats/, 'Shoes'],
  [/coat|jacket|outerwear|blazer|parka|gilet/, 'Outerwear'],
  [/dress|gown|jumpsuit|romper|playsuit/, 'Dresses'],
  [/pant|jean|skirt|short|trouser|legging/, 'Bottoms'],
  [/shirt|top|sweater|knit|cardigan|hoodie|blouse|tee|jumper|vest/, 'Tops'],
  [
    /jewel|accessor|scarf|scarves|belt|hat|glove|sunglass|watch|earring|necklace|bracelet|sock|tights|hosiery/,
    'Accessories',
  ],
];
const fromWords = (words: string): ShopCategory | null =>
  CATEGORY_WORDS.find(([re]) => re.test(words.toLowerCase()))?.[1] ?? null;

// A product's category as one of ours: the deepest level of the catalogue's path that names one
// (the root names them all, so it is never asked), else what its title ends on.
function categoryOf(product: z.infer<typeof Product>): ShopCategory {
  const levels = [
    product.category?.title,
    ...[...(product.category?.path ?? [])].reverse().map((p) => p.title),
  ];
  for (const level of levels) {
    if (!level || /^apparel/i.test(level)) continue;
    const cat = fromWords(level);
    if (cat) return cat;
  }
  return fromWords(product.title) ?? categoryFromWords('', product.title);
}

// A product as the Shop shows it: its cheapest offer in her currency that is in stock. One with
// no such offer, or no https link, is not shown.
export function toItem(raw: unknown, currency: string): CatalogueItem | null {
  const parsed = Product.safeParse(raw);
  if (!parsed.success) return null;
  const p = parsed.data;
  const offer = (p.offers ?? [])
    .filter(
      (o) =>
        o.price.currency === currency &&
        o.price.price > 0 &&
        (o.availability ?? 'InStock') === 'InStock' &&
        httpsOnly(o.url),
    )
    .sort((a, b) => a.price.price - b.price.price)[0];
  if (!offer || !p.title.trim()) return null;
  return {
    id: p.id.slice(0, 64),
    name: p.title.trim().slice(0, 200),
    brand: p.brands?.[0]?.name.trim().slice(0, 120) || null,
    category: categoryOf(p),
    price: offer.price.price,
    currency,
    retailer: retailerOf(offer.domain).slice(0, 120) || offer.domain.slice(0, 120),
    domain: offer.domain.slice(0, 120),
    url: offer.url,
    image: pictureFor(p),
  };
}

export class CatalogueError extends Error {}

export function createChannel3(apiKey: string, fetchFn: Fetch = fetch) {
  // Brand ids are the catalogue's, not hers: a small per-instance memory, as the place search's.
  const brandIds = new Map<string, string | null>();

  async function call(path: string, init: RequestInit): Promise<unknown> {
    let res: Response;
    try {
      res = await fetchFn(`${BASE}${path}`, {
        ...init,
        headers: { 'x-api-key': apiKey, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new CatalogueError('unreachable');
    }
    if (!res.ok) throw new CatalogueError(`status_${res.status}`);
    return res.json();
  }

  // The catalogue's id for a brand she named, when it has that brand under the same name. A
  // lookup that fails is not remembered; a brand it does not carry is.
  async function brandId(name: string, market: ShopMarket): Promise<string | null> {
    const key = brandKey(name);
    if (!key) return null;
    const hit = brandIds.get(key);
    if (hit !== undefined) return hit;
    let found: string | null = null;
    try {
      const page = BrandPage.parse(
        await call(
          `/v1/brands/search?limit=5&country=${market.country}&query=${encodeURIComponent(name)}`,
          { method: 'GET' },
        ),
      );
      found = page.brands.find((b) => brandKey(b.name) === key)?.id ?? null;
    } catch {
      return null;
    }
    if (brandIds.size > 2000) brandIds.clear();
    brandIds.set(key, found);
    return found;
  }

  return {
    async brandIdsFor(names: readonly string[], market: ShopMarket): Promise<string[]> {
      const ids = await Promise.all(names.slice(0, BRANDS_ASKED).map((n) => brandId(n, market)));
      return [...new Set(ids.filter((id): id is string => id !== null))];
    },

    // One product by its id, as it stands now (its price and its link are fresh). A product the
    // catalogue no longer holds in her market is null.
    async product(id: string, market: ShopMarket): Promise<CatalogueItem | null> {
      try {
        return toItem(
          await call(
            `/v1/products/${encodeURIComponent(id)}?country=${market.country}&currency=${market.currency}`,
            { method: 'GET' },
          ),
          market.currency,
        );
      } catch (err) {
        if (err instanceof CatalogueError && err.message === 'status_404') return null;
        throw err;
      }
    },

    async search(s: CatalogueSearch): Promise<CatalogueItem[]> {
      const page = SearchPage.parse(
        await call('/v1/search', {
          method: 'POST',
          body: JSON.stringify({
            query: s.q,
            limit: s.limit,
            filters: {
              price: { max_price: s.maxPrice },
              ...(s.gender ? { gender: s.gender } : {}),
              ...(s.brandIds?.length ? { brand_ids: s.brandIds } : {}),
            },
            config: { country: s.market.country, currency: s.market.currency },
          }),
        }),
      );
      return page.products.flatMap((p) => toItem(p, s.market.currency) ?? []);
    },
  };
}
export type Catalogue = ReturnType<typeof createChannel3>;
