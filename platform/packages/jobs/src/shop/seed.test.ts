import { describe, expect, it, vi } from 'vitest';
import type { Catalogue, CatalogueItem } from './channel3';
import { findSeedPiece, matchSeed, seedOffers } from './seed';

const item = (over: Partial<CatalogueItem> = {}): CatalogueItem => ({
  id: 'a',
  name: 'Wool crew-neck jumper',
  brand: 'COS',
  category: 'Tops',
  price: 95,
  currency: 'EUR',
  retailer: 'COS',
  domain: 'www.cos.com',
  url: 'https://buy.trychannel3.com/a',
  image: 'https://cdn.trychannel3.com/a',
  ...over,
});
const jumper = { name: 'Navy crew-neck jumper', category: 'Tops', brand: 'COS', host: null };
const ie = { country: 'IE', currency: 'EUR' } as const;

describe('matchSeed', () => {
  it('with her link, takes only the same shop’s piece of the same garment', () => {
    const arket = item({ id: 'arket', domain: 'arket.com' });
    const cos = item({ id: 'cos' });
    expect(matchSeed([arket, cos], { ...jumper, host: 'cos.com' })?.id).toBe('cos');
    expect(matchSeed([arket], { ...jumper, host: 'cos.com' })).toBeNull();
    expect(
      matchSeed([item({ name: 'Wool cardigan' })], { ...jumper, host: 'www.cos.com' }),
    ).toBeNull();
  });

  it('in words alone, takes the brand she named, then the first of the garment', () => {
    const mango = item({ id: 'mango', brand: 'Mango' });
    const cos = item({ id: 'cos' });
    expect(matchSeed([mango, cos], jumper)?.id).toBe('cos');
    expect(matchSeed([mango], jumper)?.id).toBe('mango');
    expect(matchSeed([item({ category: 'Bottoms' })], jumper)).toBeNull();
  });
});

describe('findSeedPiece', () => {
  it('asks her brand first, then openly', async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce([item({ name: 'Wool scarf' })])
      .mockResolvedValueOnce([item({ id: 'open', brand: 'Arket' })]);
    const catalogue = {
      brandIdsFor: vi.fn(async () => ['b1']),
      search,
    } as unknown as Catalogue;
    expect((await findSeedPiece(catalogue, jumper, ie))?.id).toBe('open');
    expect(search.mock.calls[0]?.[0]).toMatchObject({
      q: 'COS Navy crew-neck jumper',
      brandIds: ['b1'],
      market: ie,
    });
    expect(search.mock.calls[1]?.[0]).not.toHaveProperty('brandIds');
  });
});

describe('seedOffers', () => {
  const gb = { country: 'GB', currency: 'GBP' } as const;
  const us = { country: 'US', currency: 'USD' } as const;
  const au = { country: 'AU', currency: 'AUD' } as const;
  const anchor = item({ id: 'cos' });

  it('takes the same product in each market, in that market’s currency and link', async () => {
    const product = vi.fn(async (_id: string, m: { country: string; currency: string }) =>
      m.country === 'AU'
        ? null
        : item({
            currency: m.currency,
            price: 80,
            url: `https://buy.trychannel3.com/${m.country}`,
          }),
    );
    const catalogue = {
      product,
      brandIdsFor: vi.fn(async () => []),
      search: vi.fn(),
    } as unknown as Catalogue;
    const offers = await seedOffers(catalogue, anchor, jumper, [gb, us, au]);
    expect(product).toHaveBeenCalledWith('cos', us);
    expect(offers).toEqual({
      GB: { url: 'https://buy.trychannel3.com/GB', price: 80, currency: 'GBP' },
      US: { url: 'https://buy.trychannel3.com/US', price: 80, currency: 'USD' },
    });
  });

  it('else the same brand’s same garment there, never another brand’s', async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce([item({ id: 'au', currency: 'AUD', price: 150 })])
      .mockResolvedValueOnce([item({ id: 'mango', brand: 'Mango', currency: 'AUD' })]);
    const catalogue = {
      product: vi.fn(async () => null),
      brandIdsFor: vi.fn(async () => ['b1']),
      search,
    } as unknown as Catalogue;
    expect(await seedOffers(catalogue, anchor, jumper, [au])).toEqual({
      AU: { url: 'https://buy.trychannel3.com/a', price: 150, currency: 'AUD' },
    });
    expect(search.mock.calls[0]?.[0]).toMatchObject({ brandIds: ['b1'], market: au });
    expect(await seedOffers(catalogue, anchor, jumper, [au])).toEqual({});
  });

  it('leaves out a market the catalogue fails on, and says so', async () => {
    const onError = vi.fn();
    const catalogue = {
      product: vi.fn(async () => {
        throw new Error('status_500');
      }),
    } as unknown as Catalogue;
    expect(await seedOffers(catalogue, anchor, jumper, [us], onError)).toEqual({});
    expect(onError).toHaveBeenCalledWith(us, expect.any(Error));
  });
});
