import { Proposal, SeedDrop } from '@robes/contracts';
import { verifiedUserId } from '@robes/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const profile = { timezone: 'Europe/London', currency: 'GBP' };
const repos = {
  profiles: { get: vi.fn(async () => profile as typeof profile | undefined) },
  seeds: {
    had: vi.fn(async () => new Set<string>()),
    land: vi.fn(async () => true),
    retire: vi.fn(async () => 0),
  },
};
vi.mock('../db', () => ({ repos }));
// The real env, with SEEDS_OFF set per test.
const flags = vi.hoisted(() => ({}) as { SEEDS_OFF?: string });
vi.mock('../env', async (importOriginal) => {
  const { env } = await importOriginal<typeof import('../env')>();
  return {
    env: new Proxy(env, {
      get: (target, key) => (key === 'SEEDS_OFF' ? flags.SEEDS_OFF : Reflect.get(target, key)),
    }),
  };
});

const { DROPS, landingsOf, landSeeds } = await import('.');
const GB = { country: 'GB', currency: 'GBP' } as const;
const IE = { country: 'IE', currency: 'EUR' } as const;
const ANN = verifiedUserId('11111111-1111-4111-8111-111111111111');
const DROP = SeedDrop.parse({
  seedId: 'xmas-2026',
  liveFrom: '2026-11-23',
  liveUntil: '2027-01-06',
  looks: [
    {
      lookId: 'xmas-01',
      name: 'Red sequins',
      tags: ['Occasion'],
      seasons: ['winter'],
      image: { width: 1500, height: 2000, blurhash: null, widths: [320, 640] },
      pieces: [
        {
          name: 'Merlot Sequin Midi Skirt',
          category: 'Bottoms',
          brand: 'Freemans',
          prices: { GBP: 43 },
          urls: { uk: 'https://www.freemans.com/skirt', ie: 'https://www.freemans.ie/skirt' },
          image: { width: 800, height: 800, blurhash: null, widths: [320, 640] },
        },
      ],
    },
  ],
});

beforeEach(() => vi.clearAllMocks());

describe('the drops in the repo', () => {
  it('hold every look to the drop schema, with unique ids across drops', () => {
    for (const drop of DROPS) expect(SeedDrop.parse(drop)).toEqual(drop);
    expect(new Set(DROPS.map((d) => d.seedId)).size).toBe(DROPS.length);
  });
});

describe('landingsOf', () => {
  it('shapes each piece as a proposal priced in her currency, and points at the shared picture', () => {
    const [look] = landingsOf(DROP, GB);
    expect(look?.image?.catalogBase).toBe('catalog/seeds/xmas-2026/xmas-01');
    const proposal = Proposal.parse(look?.proposals[0]);
    expect(proposal).toMatchObject({
      name: 'Merlot Sequin Midi Skirt',
      pricePoint: '£43',
      url: 'https://www.freemans.com/skirt',
    });
    const ie = Proposal.parse(landingsOf(DROP, IE)[0]?.proposals[0]);
    expect(ie).toMatchObject({ pricePoint: '', url: 'https://www.freemans.ie/skirt' });
    // The piece's still is its own catalog picture, keyed by the proposal it belongs to.
    expect(look?.stills[proposal.key]?.catalogBase).toBe('catalog/seeds/xmas-2026/xmas-01-1');
  });

  it('reads exactly as the shape seeds stored before the shared builder (plan 2026-12-10, S4)', () => {
    const [look] = landingsOf(DROP, IE);
    const stored = look?.proposals[0] ?? {};
    // What landingsOf wrote by hand until the builder: an unlinked piece carried nulls.
    const before = {
      key: stored.key,
      name: 'Merlot Sequin Midi Skirt',
      category: 'Bottoms',
      color: '',
      brand: 'Freemans',
      retailerHint: '',
      pricePoint: '',
      role: null,
      wishlisted: false,
      wishlistItemId: null,
      capture: null,
      url: 'https://www.freemans.ie/skirt',
    };
    expect(Proposal.parse(stored)).toEqual(Proposal.parse(before));
  });
});

describe('a piece found in the Shop', () => {
  it('carries the catalogue’s picture and its Channel3 link, and no still of ours', () => {
    const base = DROP.looks[0];
    const piece = base?.pieces[0];
    if (!base || !piece) throw new Error('fixture');
    const shop = SeedDrop.parse({
      ...DROP,
      looks: [
        {
          ...base,
          pieces: [
            {
              ...piece,
              image: null,
              picture: 'https://cdn.trychannel3.com/skirt',
              urls: { uk: 'https://buy.trychannel3.com/uk', ie: 'https://buy.trychannel3.com/ie' },
            },
          ],
        },
      ],
    });
    const [look] = landingsOf(shop, GB);
    expect(Proposal.parse(look?.proposals[0])).toMatchObject({
      url: 'https://buy.trychannel3.com/uk',
      picture: 'https://cdn.trychannel3.com/skirt',
    });
    expect(look?.stills).toEqual({});
  });

  it('reads a picture off the catalogue’s CDN as none', () => {
    const piece = SeedDrop.parse({
      ...DROP,
      looks: DROP.looks.map((l) => ({
        ...l,
        pieces: l.pieces.map((p) => ({ ...p, picture: 'https://example.com/x.jpg' })),
      })),
    }).looks[0]?.pieces[0];
    expect(piece?.picture).toBeNull();
  });
});

describe('a piece in every market', () => {
  const offers = {
    GB: { url: 'https://buy.trychannel3.com/gb', price: 45.99, currency: 'GBP' },
    IE: { url: 'https://buy.trychannel3.com/ie', price: 49.95, currency: 'EUR' },
    US: { url: 'https://buy.trychannel3.com/us', price: 59.9, currency: 'USD' },
  };
  const drop = SeedDrop.parse({
    ...DROP,
    looks: DROP.looks.map((l) => ({
      ...l,
      pieces: l.pieces.map((p) => ({ ...p, shopId: 'zara-barrel', offers })),
    })),
  });
  const shown = (market: { country: string; currency: string }) =>
    Proposal.parse(landingsOf(drop, market as never)[0]?.proposals[0]);

  it('shows her own shop’s link and price in her currency', () => {
    expect(shown({ country: 'US', currency: 'USD' })).toMatchObject({
      url: 'https://buy.trychannel3.com/us',
      pricePoint: '$60',
    });
    expect(shown(GB)).toMatchObject({ url: 'https://buy.trychannel3.com/gb', pricePoint: '£46' });
  });

  it('takes Ireland’s for a euro market it has no offer in', () => {
    expect(shown({ country: 'FR', currency: 'EUR' })).toMatchObject({
      url: 'https://buy.trychannel3.com/ie',
      pricePoint: '€50',
    });
  });

  it('falls back to the drop’s own link, with no price, where her market has none', () => {
    expect(shown({ country: 'AU', currency: 'AUD' })).toMatchObject({
      url: 'https://www.freemans.ie/skirt',
      pricePoint: '',
    });
  });
});

describe('landSeeds', () => {
  it('lands a live drop she has not had, in her currency', async () => {
    await landSeeds(ANN, new Date('2026-11-23T09:00:00Z'), [DROP]);
    expect(repos.seeds.land).toHaveBeenCalledWith(ANN, 'xmas-2026', expect.any(Array));
    expect(repos.seeds.retire).not.toHaveBeenCalled();
  });

  it('lands nothing she has had, and nothing before the drop starts', async () => {
    repos.seeds.had.mockResolvedValueOnce(new Set(['xmas-2026']));
    await landSeeds(ANN, new Date('2026-12-01T09:00:00Z'), [DROP]);
    await landSeeds(ANN, new Date('2026-11-22T09:00:00Z'), [DROP]);
    expect(repos.seeds.land).not.toHaveBeenCalled();
  });

  it('retires an ended drop in her calendar, not the server’s', async () => {
    // 00:30 UTC on 7 Jan is still 6 Jan in New York: the drop is live there for a few hours more.
    repos.profiles.get.mockResolvedValueOnce({ timezone: 'America/New_York', currency: 'EUR' });
    await landSeeds(ANN, new Date('2027-01-07T00:30:00Z'), [DROP]);
    expect(repos.seeds.retire).not.toHaveBeenCalled();
    await landSeeds(ANN, new Date('2027-01-07T09:00:00Z'), [DROP]);
    expect(repos.seeds.retire).toHaveBeenCalledWith(ANN, ['xmas-2026']);
    expect(repos.seeds.land).toHaveBeenCalledTimes(1);
  });

  it('lands and retires nothing where seeds are off (e2e)', async () => {
    flags.SEEDS_OFF = '1';
    try {
      await landSeeds(ANN, new Date('2026-12-01T09:00:00Z'), [DROP]);
      await landSeeds(ANN, new Date('2027-02-01T09:00:00Z'), [DROP]);
    } finally {
      delete flags.SEEDS_OFF;
    }
    expect(repos.profiles.get).not.toHaveBeenCalled();
    expect(repos.seeds.land).not.toHaveBeenCalled();
  });
});
