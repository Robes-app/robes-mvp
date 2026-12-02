import { applyAsk } from '@robes/core/looks';
import { pieceEyebrow } from '@robes/core/wardrobe';
import { describe, expect, it } from 'vitest';
import { askChanges, askRack, rackFromLook, rackUpdate, swapForWish } from './rack';

const coat = {
  id: '11111111-1111-4111-8111-111111111111',
  label: 'Camel coat',
  category: 'Outerwear' as const,
  brand: 'Max Mara',
};
const tee = {
  id: '22222222-2222-4222-8222-222222222222',
  label: 'Cream tee',
  category: 'Tops' as const,
  brand: null,
};
const mules = {
  key: 'p-aaaa1111',
  name: 'Black mules',
  category: 'Shoes' as const,
  color: 'black',
  brand: 'Toteme',
  retailerHint: 'toteme.com',
  pricePoint: '€390',
  role: 'exclamation' as const,
  wishlisted: false,
  wishlistItemId: null,
};

describe('the rack, shared by both clients', () => {
  const look = {
    pieces: [
      { piece: coat, role: 'anchor' as const },
      { piece: tee, role: 'canvas' as const },
    ],
    proposals: [mules],
    styling: { [tee.id]: 'tucked at the front' },
    edits: {},
  };

  it('reads a look in the formula’s order and writes it back', () => {
    const rack = rackFromLook(look as never);
    expect(rack.rows.map((r) => r.name)).toEqual(['Cream tee', 'Camel coat', 'Black mules']);
    expect(rackUpdate(rack, { keepEdits: false })).toEqual({
      pieces: [
        { pieceId: tee.id, role: 'canvas' },
        { pieceId: coat.id, role: 'anchor' },
      ],
      proposals: [mules],
      styling: { [tee.id]: 'tucked at the front' },
    });
  });

  // Filing keeps her picture current (Annie, 26 Nov): the write says which found row became what.
  it('names each found row filed in the write, and nothing when none was', () => {
    const rack = rackFromLook(look as never);
    expect(rackUpdate(rack, { keepEdits: false }).filed).toBeUndefined();
    const rows = rack.rows.map((r) =>
      r.pieceId === tee.id
        ? { ...r, filedFrom: 'p-found001' }
        : r.proposal
          ? { ...r, filedFrom: r.key }
          : r,
    );
    expect(rackUpdate({ ...rack, rows }, { keepEdits: false }).filed).toEqual([
      { from: 'p-found001', to: tee.id },
      { from: mules.key, to: mules.key },
    ]);
  });

  it('sends the prompt her rack by id, the anchor kept, and lands an edit with its notes', () => {
    const rack = rackFromLook(look as never);
    expect(askRack(rack, coat.id)).toEqual([
      {
        key: tee.id,
        pieceId: tee.id,
        proposal: null,
        keep: false,
        was: null,
        styled: 'tucked at the front',
      },
      { key: coat.id, pieceId: coat.id, proposal: null, keep: true, was: null, styled: null },
      {
        key: 'p-aaaa1111',
        pieceId: null,
        proposal: { name: 'Black mules', category: 'Shoes', brand: 'Toteme' },
        keep: false,
        was: null,
        styled: null,
      },
    ]);
    // A wish the draft was started from is kept as the anchor is.
    const wished = rackFromLook({
      ...look,
      proposals: [{ ...mules, anchor: true }],
    } as never);
    expect(askRack(wished, null).find((r) => r.key === 'p-aaaa1111')?.keep).toBe(true);
    const result = {
      swaps: [
        {
          key: 'p-aaaa1111',
          to: {
            pieceId: '33333333-3333-4333-8333-333333333333',
            name: 'Loafers',
            category: 'Shoes',
            brand: null,
          },
        },
      ],
      back: [],
      backAll: false,
      styled: [],
    };
    expect(askChanges(result)).toBe(true);
    const next = applyAsk(rack, result);
    const update = rackUpdate(next, { keepEdits: true });
    expect(update.proposals).toEqual([]);
    expect(update.edits).toEqual({
      '33333333-3333-4333-8333-333333333333': {
        was: expect.objectContaining({ key: 'p-aaaa1111' }),
      },
    });
    expect(askChanges({ swaps: [], back: [], backAll: false, styled: [] })).toBe(false);
    // A piece added to the look is a change too, with no row swapped.
    expect(
      askChanges({
        swaps: [],
        adds: [
          {
            pieceId: '33333333-3333-4333-8333-333333333333',
            name: 'x',
            category: 'Shoes',
            brand: null,
          },
        ],
        back: [],
        backAll: false,
        styled: [],
      }),
    ).toBe(true);
  });

  it('carries each piece’s subcategory, so the rack and the wardrobe share one eyebrow', () => {
    const knit = { ...tee, label: 'Grey jumper', categoryL2: 'Jumpers & sweaters', brand: 'COS' };
    const rack = rackFromLook({ ...look, pieces: [{ piece: knit, role: 'canvas' }] } as never);
    const row = rack.rows.find((r) => r.pieceId === knit.id);
    expect(row).toMatchObject({ category: 'Tops', categoryL2: 'Jumpers & sweaters' });
    if (!row) throw new Error('no row');
    expect(pieceEyebrow({ ...row, categoryL2: row.categoryL2 ?? null })).toEqual({
      category: 'Knitwear',
      brand: 'COS',
    });
  });
});

describe('a swap for a wish', () => {
  const look = {
    pieces: [
      { piece: coat, role: 'anchor' as const },
      { piece: tee, role: 'canvas' as const },
    ],
    proposals: [],
    styling: { [tee.id]: 'tucked at the front' },
    edits: {},
  };
  const wish = {
    id: '33333333-3333-4333-8333-333333333333',
    label: 'Silk shirt',
    category: 'Tops' as const,
    color: 'ivory',
    brand: 'Toteme',
    sourceLabel: 'toteme.com',
    price: 290,
    currency: 'EUR',
  };

  it('puts the wish in the row’s place and role, as a piece to find that remembers the row', () => {
    const rack = rackFromLook(look as never);
    const next = swapForWish(rack, tee.id, wish);
    const at = rack.rows.findIndex((r) => r.key === tee.id);
    expect(next.rows.map((r) => r.name)).toEqual(
      rack.rows.map((r) => (r.key === tee.id ? 'Silk shirt' : r.name)),
    );
    const row = next.rows[at];
    expect(row?.pieceId).toBeNull();
    expect(row?.role).toBe('canvas');
    expect(row?.proposal).toMatchObject({
      wishlisted: true,
      wishlistItemId: wish.id,
      role: 'canvas',
    });
    expect(next.edits[row?.key ?? '']?.was?.name).toBe('Cream tee');
    expect(next.edits[tee.id]).toBeUndefined();
    expect(next.styling[tee.id]).toBeUndefined();
  });

  it('changes nothing for a row that is not on the rack', () => {
    const rack = rackFromLook(look as never);
    expect(swapForWish(rack, 'p-missing0', wish)).toBe(rack);
  });
});

describe('shopRow', () => {
  it('puts a Shop piece on the rack as a piece to find with its shop page', async () => {
    const { shopRow } = await import('./rack');
    const row = shopRow(
      {
        id: '4PwlxxG',
        name: 'Flare jeans',
        brand: 'COS',
        category: 'Bottoms',
        price: 89,
        currency: 'GBP',
        retailer: 'cos.com',
        url: 'https://buy.trychannel3.com/a',
        image: 'https://cdn.trychannel3.com/a',
      },
      'p-shop0001',
    );
    expect(row).toMatchObject({
      key: 'p-shop0001',
      pieceId: null,
      name: 'Flare jeans',
      brand: 'COS',
    });
    expect(row.proposal).toMatchObject({
      retailerHint: 'cos.com',
      pricePoint: '£89',
      wishlisted: false,
      wishlistItemId: null,
      url: 'https://buy.trychannel3.com/a',
      picture: 'https://cdn.trychannel3.com/a',
    });
  });
});

describe('a Shop piece’s picture on a proposal', () => {
  it('is kept only from the catalogue CDN, and a bad one never fails the row', async () => {
    const { Proposal, shopPictureImage } = await import('./index');
    const row = { key: 'p-shop0001', name: 'Flare jeans', category: 'Bottoms' };
    const read = (picture: unknown) => Proposal.parse({ ...row, picture }).picture;
    expect(read('https://cdn.trychannel3.com/a')).toBe('https://cdn.trychannel3.com/a');
    expect(read('https://evil.example/a.jpg')).toBeNull();
    expect(read('http://cdn.trychannel3.com/a')).toBeNull();
    expect(read(42)).toBeNull();
    expect(Proposal.parse(row).picture).toBeUndefined();
    // Drawn as a cutout is: whole, on white, with nothing of hers behind it.
    expect(shopPictureImage('https://cdn.trychannel3.com/a')).toMatchObject({
      cutout: 'https://cdn.trychannel3.com/a',
      renditions: [],
    });
    expect(shopPictureImage(null)).toBeNull();
  });
});
