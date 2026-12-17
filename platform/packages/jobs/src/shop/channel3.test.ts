import { describe, expect, it, vi } from 'vitest';
import { CatalogueError, createChannel3, retailerOf, toItem } from './channel3';

const product = (over: Record<string, unknown> = {}) => ({
  id: '4PwlxxG',
  title: '1978 D-akemi Flare Jeans',
  brands: [{ id: 'c7zM', name: 'Diesel' }],
  images: [
    { url: 'https://cdn.trychannel3.com/side', is_main_image: false },
    { url: 'https://cdn.trychannel3.com/main', is_main_image: true },
  ],
  category: {
    slug: 'jeans-3',
    title: 'Jeans',
    path: [{ title: 'Apparel & Accessories' }, { title: 'Clothing' }, { title: 'Pants' }],
  },
  offers: [
    {
      url: 'https://buy.trychannel3.com/a',
      domain: 'ssense.com',
      price: { price: 180, currency: 'EUR' },
      availability: 'InStock',
      max_commission_rate: 0.075,
    },
  ],
  ...over,
});
const offer = (price: number, over: Record<string, unknown> = {}) => ({
  url: `https://buy.trychannel3.com/${price}`,
  domain: 'www.cos.com',
  price: { price, currency: 'EUR' },
  availability: 'InStock',
  ...over,
});
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const market = { country: 'IE', currency: 'EUR' } as const;

describe('toItem', () => {
  it('reads a product as the Shop shows it', () => {
    expect(toItem(product(), 'EUR')).toEqual({
      id: '4PwlxxG',
      name: '1978 D-akemi Flare Jeans',
      brand: 'Diesel',
      category: 'Bottoms',
      price: 180,
      currency: 'EUR',
      retailer: 'ssense.com',
      domain: 'ssense.com',
      url: 'https://buy.trychannel3.com/a',
      image: 'https://cdn.trychannel3.com/main',
    });
  });
  it('takes the cheapest offer in her currency that is in stock', () => {
    const item = toItem(
      product({
        offers: [
          offer(90),
          offer(60, { availability: 'OutOfStock' }),
          offer(50, { price: { price: 50, currency: 'GBP' } }),
          offer(70),
        ],
      }),
      'EUR',
    );
    expect(item?.price).toBe(70);
    expect(item?.retailer).toBe('cos.com');
  });
  it('leaves out a product with no offer to show', () => {
    expect(toItem(product({ offers: [] }), 'EUR')).toBeNull();
    expect(toItem(product({ offers: [offer(40, { url: 'http://shop.example/x' })] }), 'EUR')).toBe(
      null,
    );
    expect(toItem(product(), 'GBP')).toBeNull();
    expect(toItem({ nonsense: true }, 'EUR')).toBeNull();
  });
  it('shows a picture only from the catalogue CDN, over https, without its query', () => {
    const image = (url: string) => toItem(product({ images: [{ url }] }), 'EUR')?.image;
    expect(image('http://cdn.trychannel3.com/a')).toBeNull();
    expect(image('https://cdn.example/a.jpg')).toBeNull();
    expect(image('https://cdn.trychannel3.com/a?aid=01M8&mid=NLmP')).toBe(
      'https://cdn.trychannel3.com/a',
    );
  });
  it('shows the piece alone before a model wearing it', () => {
    const cdn = (name: string) => `https://cdn.trychannel3.com/${name}`;
    const onModel = { url: cdn('model'), is_main_image: true, shot_type: 'on_model' };
    const hero = { url: cdn('hero'), shot_type: 'hero' };
    const picture = (over: Record<string, unknown>) => toItem(product(over), 'EUR')?.image;
    // Its sticker (the product cut out) leads.
    expect(picture({ images: [onModel, hero], sticker_url: cdn('stickers/s-v2') })).toBe(
      cdn('stickers/s-v2'),
    );
    // Then a background-removed shot, the main image's first.
    expect(
      picture({ images: [{ ...onModel, cleaned_url: cdn('clean') }, hero], sticker_url: null }),
    ).toBe(cdn('clean'));
    // Then a shot of the piece alone; the model only when there is nothing else.
    expect(picture({ images: [onModel, hero] })).toBe(cdn('hero'));
    expect(picture({ images: [onModel] })).toBe(cdn('model'));
    expect(picture({ images: [] })).toBeNull();
  });
  it('files a piece by the catalogue category, else by its name', () => {
    expect(toItem(product({ category: { title: 'Handbags', path: [] } }), 'EUR')?.category).toBe(
      'Bags',
    );
    expect(toItem(product({ category: null, title: 'Wool coat' }), 'EUR')?.category).toBe(
      'Outerwear',
    );
  });
});

describe('retailerOf', () => {
  it('drops the storefront prefix', () => {
    expect(retailerOf('shop.mango.com')).toBe('mango.com');
    expect(retailerOf('www2.hm.com')).toBe('hm.com');
    expect(retailerOf('net-a-porter.com')).toBe('net-a-porter.com');
  });
});

describe('createChannel3', () => {
  it('asks for her words within the ceiling, in her market, and never names her', async () => {
    const fetchFn = vi.fn(async () => json({ products: [product(), { broken: true }] }));
    const c3 = createChannel3('key-123', fetchFn);
    const items = await c3.search({
      q: 'white flare jeans',
      market,
      maxPrice: 375,
      gender: 'female',
      brandIds: ['c7zM'],
      limit: 12,
    });
    expect(items).toHaveLength(1);
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.trychannel3.com/v1/search');
    expect(init.headers).toEqual({ 'x-api-key': 'key-123', 'content-type': 'application/json' });
    expect(JSON.parse(init.body as string)).toEqual({
      query: 'white flare jeans',
      limit: 12,
      filters: { price: { max_price: 375 }, gender: 'female', brand_ids: ['c7zM'] },
      config: { country: 'IE', currency: 'EUR' },
    });
  });
  it('fails as a catalogue error, never with the provider text', async () => {
    const c3 = createChannel3('k', async () => json({ detail: 'Invalid API key' }, 401));
    await expect(
      c3.search({ q: 'coat', market, maxPrice: 100, gender: null, limit: 5 }),
    ).rejects.toEqual(new CatalogueError('status_401'));
    const down = createChannel3('k', async () => {
      throw new Error('socket hang up');
    });
    await expect(
      down.search({ q: 'coat', market, maxPrice: 100, gender: null, limit: 5 }),
    ).rejects.toEqual(new CatalogueError('unreachable'));
  });
  it('finds the ids of the brands she named, by name, and asks once', async () => {
    const fetchFn = vi.fn(async (url: string) =>
      url.includes('query=S%C3%A9zane')
        ? json({
            brands: [
              { id: 'wG3O', name: 'Sezane' },
              { id: 'gTOY', name: 'Suzanne Rae' },
            ],
          })
        : json({ brands: [{ id: 'AU0p', name: 'Arketipo' }] }),
    );
    const c3 = createChannel3('k', fetchFn);
    expect(await c3.brandIdsFor(['Sézane', 'Arket'], market)).toEqual(['wG3O']);
    expect(await c3.brandIdsFor(['sezane', 'Arket'], market)).toEqual(['wG3O']);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
  it('reads one product in her market, and a missing one as nothing', async () => {
    const fetchFn = vi.fn(async (url: string) =>
      url.includes('/gone') ? json({ detail: 'Not found' }, 404) : json(product()),
    );
    const c3 = createChannel3('k', fetchFn);
    expect((await c3.product('4PwlxxG', market))?.price).toBe(180);
    expect(fetchFn.mock.calls[0]?.[0]).toBe(
      'https://api.trychannel3.com/v1/products/4PwlxxG?country=IE&currency=EUR',
    );
    expect(await c3.product('gone', market)).toBeNull();
  });
  it('goes on without a brand whose lookup failed', async () => {
    const c3 = createChannel3('k', async () => json({}, 500));
    expect(await c3.brandIdsFor(['COS'], market)).toEqual([]);
  });
});
