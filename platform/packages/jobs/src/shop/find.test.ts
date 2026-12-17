import { describe, expect, it, vi } from 'vitest';
import { CatalogueError, type CatalogueItem } from './channel3';
import { choose, createShopFinder, priceIn, sameKind } from './find';

const item = (over: Partial<CatalogueItem> = {}): CatalogueItem => ({
  id: 'a',
  name: 'Flare jeans',
  brand: 'Mango',
  category: 'Bottoms',
  price: 60,
  currency: 'EUR',
  retailer: 'mango.com',
  domain: 'mango.com',
  url: 'https://buy.trychannel3.com/a',
  image: null,
  ...over,
});
const her = {
  currency: 'EUR',
  timezone: 'Europe/Dublin',
  investmentLevel: 'under_500',
  gender: 'woman',
  brands: ['COS'],
};
const jeans = { name: 'Flare jeans', category: 'Bottoms', color: 'White', brand: 'Sézane' };

describe('choose', () => {
  it('takes the brand Robes named, then a brand of hers, then the first that fits', () => {
    const items = [
      item({ id: 'mango' }),
      item({ id: 'cos', brand: 'COS' }),
      item({ id: 'sezane', brand: 'Sezane' }),
    ];
    expect(choose(items, jeans, 60, ['COS'])?.id).toBe('sezane');
    expect(choose(items.slice(0, 2), jeans, 60, ['COS'])?.id).toBe('cos');
    expect(choose(items.slice(0, 1), jeans, 60, ['COS'])?.id).toBe('mango');
  });
  it('never takes a piece above the ceiling or of another category', () => {
    expect(choose([item({ price: 61 })], jeans, 60, [])).toBeNull();
    expect(choose([item({ category: 'Tops' })], jeans, 60, [])).toBeNull();
    expect(
      choose([item({ category: 'Tops' })], { ...jeans, category: 'Loungewear' }, 60, []),
    ).not.toBe(null);
  });
});

describe('priceIn', () => {
  it('reads the figure Robes had in mind', () => {
    expect(priceIn('€295')).toBe(295);
    expect(priceIn('£1,200')).toBe(1200);
    expect(priceIn('€200–300')).toBe(250);
    expect(priceIn('')).toBeNull();
    expect(priceIn(undefined)).toBeNull();
  });
});

describe('sameKind', () => {
  it('holds a brand match to the garment she was offered', () => {
    expect(sameKind('Sezane Barry Cardigan', 'Silk camisole')).toBe(false);
    expect(sameKind('Pleated Wool Wide-Leg Trousers', 'Wide-leg tailored trousers')).toBe(true);
    expect(sameKind('Flared jean in ecru', 'Flare jeans')).toBe(true);
  });
});

describe('choose by register', () => {
  it('takes the piece nearest the price Robes had in mind, never the cheapest by default', () => {
    const items = [item({ id: 'cheap', price: 20 }), item({ id: 'near', price: 140 })];
    expect(choose(items, { ...jeans, pricePoint: '€150' }, 600, [])?.id).toBe('near');
    expect(choose(items, jeans, 600, [])?.id).toBe('cheap');
  });
});

describe('createShopFinder', () => {
  it('asks for the brand Robes named first, then everyone', async () => {
    const search = vi.fn(async (s: { brandIds?: string[] }) =>
      s.brandIds ? [item({ id: 'sez', brand: 'Sezane', price: 55 })] : [item()],
    );
    const brandIdsFor = vi.fn(async () => ['wG3O']);
    const find = createShopFinder({ search, brandIdsFor } as never, async () => true);
    expect((await find(her, [jeans]))[0]).toMatchObject({ brand: 'Sezane', pricePoint: '€55' });
    expect(brandIdsFor).toHaveBeenCalledWith(['Sézane'], { country: 'IE', currency: 'EUR' });
    expect(search).toHaveBeenCalledTimes(1);

    // The catalogue has nothing of that brand that fits: the open search answers.
    search.mockImplementation(async (s: { brandIds?: string[] }) => (s.brandIds ? [] : [item()]));
    expect((await find(her, [jeans]))[0]).toMatchObject({ brand: 'Mango' });
  });
  it('finds a real piece within her ceiling for its category, in her market', async () => {
    const search = vi.fn(async () => [item({ image: 'https://cdn.trychannel3.com/a' })]);
    const find = createShopFinder(
      { search, brandIdsFor: async () => [] } as never,
      async () => true,
    );
    expect(await find(her, [jeans])).toEqual([
      {
        name: 'Flare jeans',
        brand: 'Mango',
        retailerHint: 'mango.com',
        pricePoint: '€60',
        url: 'https://buy.trychannel3.com/a',
        picture: 'https://cdn.trychannel3.com/a',
      },
    ]);
    expect(search).toHaveBeenCalledWith({
      q: 'White Flare jeans',
      market: { country: 'IE', currency: 'EUR' },
      maxPrice: 60,
      gender: 'female',
      limit: 12,
    });
  });
  it('asks nothing while the Shop is shut', async () => {
    const search = vi.fn();
    const find = createShopFinder({ search } as never, async () => false);
    expect(await find(her, [jeans])).toEqual([null]);
    expect(search).not.toHaveBeenCalled();
  });
  it('leaves a piece as Robes wrote it when the catalogue has none or fails', async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new CatalogueError('status_500'));
    const warn = vi.fn();
    const find = createShopFinder(
      { search, brandIdsFor: async () => [] } as never,
      async () => true,
      { warn },
    );
    expect(await find(her, [jeans, { name: 'Wool coat', category: 'Outerwear' }])).toEqual([
      null,
      null,
    ]);
    expect(warn).toHaveBeenCalledWith({ reason: 'status_500' }, 'shop_find_failed');
  });
});
