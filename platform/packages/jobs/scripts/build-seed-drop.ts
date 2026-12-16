// Builds a seeded drop from its sheet and pictures (plan "Seeded Christmas looks").
//
//   pnpm --filter @robes/jobs seed:drop <folder> [--upload]
//
// <folder> holds the sheet's three tabs exported as CSV (drop.csv, looks.csv, pieces.csv) and every
// picture the sheet names (<look-id>.jpg, and a piece's own still only where the shop has none).
// Columns are read by header, so the sheet may move them, and a column the build does not know is
// left alone (an avatar, a note). A piece needs only its category and a shop link, or its name in
// words: the page is read as a pasted link is (`safeFetch` + `parseProduct`, the guards of SEC-40)
// for its name, brand, price and photo, and what the sheet says wins over what the page says. With
// CHANNEL3_API_KEY set, each piece is then found in the Shop's catalogue (`findSeedPiece`) and
// priced in every market (`seedOffers`, `SEED_MARKETS`): each member sees it in her own shop and
// currency, its links go through Channel3 so what Robes may earn is recorded, and its picture is
// the catalogue's, shown from its CDN. The runbook is docs/runbooks/seed-drops.md. Each picture is rendered to catalog/seeds/<seed-id>/<name>/{master.jpg,
// <w>.avif, <w>.webp}: under <folder>/out to look at, or into the media bucket with --upload (MEDIA_BUCKET,
// AWS_REGION and the role's own credentials). The drop's file is written to
// app/src/server/seeds/<seed-id>.ts; review it before a PR (runbook: docs/runbooks/seed-drops.md).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WEAR_FOR_ALL } from '@robes/core/filters';
import { ROBES_LOOK_NAME_MAX } from '@robes/core/looks';
import { SEED_MARKETS } from '@robes/core/seeds';
import { type ShopMarket, shopPicture } from '@robes/core/shop';
import { catalogRenditionKeys } from '@robes/media';
import { detectImageFormat, renderImage } from '@robes/media/process';
import { createMediaBucket, createMediaStorage } from '@robes/media/storage';
import {
  FetchRefused,
  type ParsedProduct,
  PHOTO_MAX_BYTES,
  parseProduct,
  safeFetch,
} from '../src/link';
import { type CatalogueItem, createChannel3 } from '../src/shop/channel3';
import { findSeedPiece, seedOffers } from '../src/shop/seed';

const [folder, flag] = process.argv.slice(2);
if (!folder) {
  console.error('usage: seed:drop <folder> [--upload]');
  process.exit(1);
}
const upload = flag === '--upload';
const bucket = process.env.MEDIA_BUCKET;
const region = process.env.AWS_REGION;
if (upload && (!bucket || !region)) {
  console.error('--upload needs MEDIA_BUCKET and AWS_REGION');
  process.exit(1);
}
const storage =
  upload && bucket && region ? createMediaStorage(createMediaBucket({ bucket, region })) : null;
const channel3Key = process.env.CHANNEL3_API_KEY;
const catalogue = channel3Key ? createChannel3(channel3Key) : null;
if (!catalogue)
  console.error('no CHANNEL3_API_KEY: links go straight to the shops, earning nothing');
const UK: ShopMarket = { country: 'GB', currency: 'GBP' };
const IE: ShopMarket = { country: 'IE', currency: 'EUR' };
const US: ShopMarket = { country: 'US', currency: 'USD' };
const hostOf = (link: string | undefined) => (link ? new URL(link).hostname : null);

// RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes.
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim()));
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

// The sheet's words, mapped to the app's own lists; anything else stops the build by name. A tag is
// any of the Lookbook's Wear it for chips, or the Christmas sheet's party / day.
const TAGS: Record<string, string> = {
  ...Object.fromEntries(WEAR_FOR_ALL.map((t) => [t.toLowerCase(), t])),
  party: 'Occasion',
  day: 'Everyday',
};
const SEASONS: Record<string, string[]> = {
  'all year': [],
  'autumn & winter': ['autumn', 'winter'],
  winter: ['winter'],
  autumn: ['autumn'],
  'spring & summer': ['spring', 'summer'],
  summer: ['summer'],
  spring: ['spring'],
};
const CATEGORIES: Record<string, string> = {
  tops: 'Tops',
  knitwear: 'Tops',
  bottoms: 'Bottoms',
  dresses: 'Dresses',
  outerwear: 'Outerwear',
  shoes: 'Shoes',
  bags: 'Bags',
  accessories: 'Accessories',
  jewellery: 'Accessories',
};
function categoryOf(sheet: string, name: string): string {
  const key = sheet.trim().toLowerCase();
  if (key === 'tailoring & suiting') {
    return /blazer|jacket|coat|waistcoat/i.test(name) ? 'Outerwear' : 'Bottoms';
  }
  const category = CATEGORIES[key];
  if (!category) throw new Error(`${name}: unknown category "${sheet}"`);
  return category;
}
const need = (row: Record<string, string>, key: string, what: string): string => {
  const value = row[key];
  if (!value) throw new Error(`${what}: no ${key}`);
  return value;
};
const price = (value: string | undefined) => {
  if (!value) return undefined;
  const n = Number(value.replace(/[^0-9.]/g, ''));
  return n > 0 ? Math.round(n) : undefined;
};
const url = (value: string | undefined) => value || null;

async function render(file: string | Uint8Array, base: string) {
  const input =
    typeof file === 'string' ? new Uint8Array(await readFile(join(folder as string, file))) : file;
  const format = detectImageFormat(input);
  if (!format) throw new Error(`${typeof file === 'string' ? file : base}: not an image`);
  const rendered = await renderImage(input, format);
  const widths = [...new Set(rendered.renditions.map((r) => r.width))];
  const manifest = {
    v: 1 as const,
    master: { width: rendered.master.width, height: rendered.master.height },
    widths,
  };
  const keys = catalogRenditionKeys(base, manifest);
  const files: [string, Uint8Array, string][] = [[keys.master, rendered.master.data, 'image/jpeg']];
  for (const r of rendered.renditions) {
    const key = keys.renditions.find((k) => k.width === r.width)?.[r.format];
    if (key) files.push([key, r.data, `image/${r.format}`]);
  }
  for (const [key, data, contentType] of files) {
    if (storage) {
      await storage.putObject(key, data, {
        contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      });
    } else {
      await mkdir(join(folder as string, 'out', key, '..'), { recursive: true });
      await writeFile(join(folder as string, 'out', key), data);
    }
  }
  return {
    width: rendered.master.width,
    height: rendered.master.height,
    blurhash: rendered.blurhash,
    widths,
  };
}

async function exists(file: string) {
  return readFile(join(folder as string, file)).then(
    () => true,
    () => false,
  );
}

// A shop's page, read once per link: null (and said why) when the shop refuses or has no product
// on it, so the sheet's own words carry that piece.
const pages = new Map<string, ParsedProduct | null>();
async function page(link: string, what: string): Promise<ParsedProduct | null> {
  if (pages.has(link)) return pages.get(link) ?? null;
  let product: ParsedProduct | null = null;
  try {
    const fetched = await safeFetch(link);
    product = parseProduct(fetched.body, fetched.url);
    if (!product) console.error(`${what}: ${link} shows no product, fill the row by hand`);
  } catch (err) {
    const reason = err instanceof FetchRefused ? err.reason : 'network';
    console.error(`${what}: ${link} could not be read (${reason}), fill the row by hand`);
  }
  pages.set(link, product);
  return product;
}

// The shop's photo of the piece, fetched with the same guards as the page.
async function shopPhoto(link: string, what: string): Promise<Uint8Array | null> {
  try {
    const fetched = await safeFetch(link.replace(/^http:\/\//i, 'https://'), {
      kind: 'image',
      maxBytes: PHOTO_MAX_BYTES,
    });
    return fetched.bytes?.length ? new Uint8Array(fetched.bytes) : null;
  } catch (err) {
    const reason = err instanceof FetchRefused ? err.reason : 'network';
    console.error(`${what}: the shop's photo could not be read (${reason}), add a file`);
    return null;
  }
}

// A page's price in the drop's currencies; any other currency is left for the sheet.
const priceIn = (product: ParsedProduct | null, currency: 'EUR' | 'GBP') =>
  product?.currency === currency && product.price ? Math.round(product.price) : undefined;

const csv = async (name: string) => parseCsv(await readFile(join(folder, name), 'utf8'));
const [dropRow] = await csv('drop.csv');
if (!dropRow) throw new Error('drop.csv: no row');
const seedId = need(dropRow, 'seed_id', 'drop');
const looksRows = (await csv('looks.csv')).sort((a, b) => Number(a.order) - Number(b.order));
const piecesRows = await csv('pieces.csv');

const looks = [];
// Rows the build cannot fill, all named in one run so the sheet is fixed in one pass.
const problems: string[] = [];
for (const row of looksRows) {
  const lookId = need(row, 'look_id', 'look');
  const seasons = SEASONS[(row.seasons ?? '').toLowerCase()];
  const tag = TAGS[(row.tag ?? '').toLowerCase()];
  if (!seasons) throw new Error(`${lookId}: unknown seasons "${row.seasons}"`);
  if (!tag) throw new Error(`${lookId}: unknown tag "${row.tag}"`);
  const base = `catalog/seeds/${seedId}/${lookId}`;
  const pieces = [];
  // A row with neither a name nor a link is an unused slot: the sheet pre-lists six per look.
  const rows = piecesRows
    .filter(
      (p) =>
        p.look_id === lookId && (p.name || p.product_url || p.product_url_uk || p.product_url_ie),
    )
    .sort((a, b) => Number(a.position) - Number(b.position));
  for (const [i, p] of rows.entries()) {
    const what = `${lookId} piece ${p.position || i + 1}`;
    // One link from any country's site serves every market; a UK or Irish link, where the sheet
    // still gives one, wins for its market.
    const ukLink = p.product_url_uk || p.product_url || undefined;
    const ieLink = p.product_url_ie || p.product_url || undefined;
    const uk = ukLink ? await page(ukLink, what) : null;
    const ie = ieLink ? await page(ieLink, what) : null;
    const shop = uk ?? ie;
    const name = p.name || shop?.label;
    if (!name) {
      problems.push(`${what}: no name, and no shop page to read one from`);
      continue;
    }
    const category = categoryOf(need(p, 'category', name), name);
    const brand = p.brand || shop?.brand || '';
    // The catalogue's piece in each market: by her link's shop where she gave one, else in words.
    // A piece linked for the other market only is not looked for here (it may be another piece):
    // that market's account falls back to the other link, as landing does.
    const linked = Boolean(ukLink || ieLink);
    const found = async (market: ShopMarket, link: string | undefined) => {
      if (!catalogue || (linked && !link)) return null;
      const want = { name, category, brand: brand || null, host: hostOf(link) };
      return findSeedPiece(catalogue, want, market).catch((err: unknown) => {
        const reason = err instanceof Error ? err.message : 'unknown';
        console.error(`${what}: the catalogue could not be asked (${reason})`);
        return null;
      });
    };
    const ukItem = await found(UK, ukLink);
    const ieItem = await found(IE, ieLink);
    // A shop that sells only in the US is anchored there.
    const either: CatalogueItem | null =
      ukItem ?? ieItem ?? (p.product_url ? await found(US, p.product_url) : null);
    // Her pick in every market, so each member sees it in her own shop and currency.
    const offers =
      catalogue && either
        ? await seedOffers(
            catalogue,
            either,
            { name, category, brand: brand || null, host: null },
            SEED_MARKETS,
            (market, err) => {
              const reason = err instanceof Error ? err.message : 'unknown';
              console.error(
                `${what}: the catalogue could not be asked for ${market.country} (${reason})`,
              );
            },
          )
        : {};
    if (catalogue) {
      const missing = SEED_MARKETS.map((m) => m.country).filter((c) => !offers[c]);
      console.error(
        !either
          ? `${what}: not in the catalogue, the shop's own link earns nothing`
          : missing.length
            ? `${what}: through Channel3, not sold in ${missing.join(', ')} (the drop's own link stands there)`
            : `${what}: through Channel3 in every market`,
      );
    }
    const picture = shopPicture(either?.image);
    const file = p.image && (await exists(p.image)) ? p.image : null;
    if (p.image && !file) console.error(`${what}: no ${p.image}, trying the shop's photo`);
    // Her file first; else the catalogue's picture, shown from its CDN; else the page's photo.
    const photo =
      file ?? (!picture && shop?.imageUrl ? await shopPhoto(shop.imageUrl, what) : null);
    if (!photo && !picture) console.error(`${what}: no photo, shown without a still`);
    const itemPrice = (item: CatalogueItem | null) => (item ? Math.round(item.price) : undefined);
    pieces.push({
      name,
      category,
      brand,
      prices: {
        EUR: price(p.price_eur) ?? itemPrice(ieItem) ?? priceIn(ie, 'EUR') ?? priceIn(uk, 'EUR'),
        GBP: price(p.price_gbp) ?? itemPrice(ukItem) ?? priceIn(uk, 'GBP') ?? priceIn(ie, 'GBP'),
      },
      // Channel3's link where the catalogue has the piece, else the page's own address once read
      // (a shop's redirect lands on the product itself).
      urls: {
        uk: ukItem?.url ?? url(uk?.sourceUrl ?? ukLink),
        ie: ieItem?.url ?? url(ie?.sourceUrl ?? ieLink),
      },
      // Stills key by their place among the pieces kept, as landing reads them.
      image: photo ? await render(photo, `${base}-${i + 1}`) : null,
      ...(photo || !picture ? {} : { picture }),
      shopId: either?.id ?? null,
      offers,
    });
  }
  const caption = need(row, 'caption', lookId).replace(/\.$/, '');
  // The tile cuts a longer name ("Graphic tee with silv…"): say so, the sheet decides.
  if (caption.length > ROBES_LOOK_NAME_MAX)
    console.error(`${lookId}: caption over ${ROBES_LOOK_NAME_MAX} characters, cut on the tile`);
  looks.push({
    lookId,
    name: caption,
    tags: [tag],
    seasons,
    image: await render(need(row, 'image', lookId), base),
    pieces,
  });
  console.error(
    `${lookId}: ${pieces.length} pieces ${storage ? 'uploaded' : 'written to <folder>/out'}`,
  );
}

if (problems.length) {
  for (const p of problems) console.error(p);
  process.exit(1);
}

const drop = {
  seedId,
  liveFrom: need(dropRow, 'live_from', 'drop'),
  liveUntil: need(dropRow, 'live_until', 'drop'),
  looks,
};
const name = seedId.toUpperCase().replace(/-/g, '_');
const out = resolve(
  dirname(fileURLToPath(import.meta.url)),
  `../../../app/src/server/seeds/${seedId}.ts`,
);
await writeFile(
  out,
  `import { SeedDrop } from '@robes/contracts';

// Generated by \`pnpm --filter @robes/jobs seed:drop\` from the drop's sheet and pictures: re-run
// it rather than editing by hand (docs/runbooks/seed-drops.md).
export const ${name} = SeedDrop.parse(${JSON.stringify(drop, null, 2)});
`,
);
console.error(`wrote ${out}`);
