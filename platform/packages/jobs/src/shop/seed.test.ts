import { describe, expect, it, vi } from 'vitest';
import type { Catalogue, CatalogueItem } from './channel3';
import { findSeedPiece, matchSeed } from './seed';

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
