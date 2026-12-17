import { describe, expect, it } from 'vitest';
import {
  type AskEdit,
  anchorName,
  applyAsk,
  askWhen,
  changeableRows,
  changedKeys,
  deckReduce,
  deckTop,
  defaultBalance,
  defaultSources,
  emptyDeck,
  forecastWord,
  frameKey,
  isProposalKey,
  lookFacts,
  lookLine,
  lookMatches,
  nameNoBrand,
  newProposalKey,
  noteShort,
  orderRack,
  pickerOrder,
  pinnedFor,
  priceFromPoint,
  proposalOf,
  type RackRow,
  type RackState,
  rackSignature,
  rowNote,
  SORTS,
  sortLooks,
  sourceBalance,
  startedLabel,
  styleSources,
  theName,
  toggleSource,
  withoutTrace,
} from './index';

const row = (key: string, name: string, role: RackRow['role'] = null): RackRow => ({
  key,
  pieceId: key,
  name,
  category: 'Tops',
  brand: null,
  role,
  proposal: null,
});

describe('copy helpers (legacy parity)', () => {
  it('caps a note at three sentences', () => {
    expect(noteShort('One. Two! Three? Four. Five.')).toBe('One. Two! Three?');
    expect(noteShort('  A late dinner,\n\n the jacket open  ')).toBe(
      'A late dinner, the jacket open',
    );
    expect(noteShort(null)).toBe('');
  });

  it('opens a piece’s box on both sources, and a wish’s on her wardrobe alone', () => {
    expect(styleSources(false, 12)).toEqual({ wardrobe: true, shop: true });
    expect(styleSources(true, 12)).toEqual({ wardrobe: true, shop: false });
    expect(styleSources(true, 0)).toEqual({ wardrobe: false, shop: true });
  });

  it('offers every piece but the anchor to Which piece?', () => {
    const rows = [
      { key: 'a', pieceId: 'coat' },
      { key: 'b', pieceId: 'jeans' },
      { key: 'p-1', pieceId: null },
    ];
    expect(changeableRows(rows, 'coat').map((r) => r.key)).toEqual(['b', 'p-1']);
    expect(changeableRows(rows, null)).toEqual(rows);
    expect(changeableRows(rows, undefined)).not.toBe(rows);
    // A wish the draft was started from is its anchor too.
    const wish = [...rows, { key: 'p-2', pieceId: null, proposal: { anchor: true } }];
    expect(changeableRows(wish, null).map((r) => r.key)).toEqual(['a', 'b', 'p-1']);
  });

  it('drops the brand from a name, never emptying it', () => {
    expect(nameNoBrand('Miu Miu ballet sneakers', 'Miu Miu')).toBe('Ballet sneakers');
    expect(nameNoBrand('Jumper by Wimbledon', 'Wimbledon')).toBe('Jumper');
    expect(nameNoBrand('Wimbledon jumper', 'Wimbledon')).toBe('Jumper');
    expect(nameNoBrand('Ganni', 'Ganni')).toBe('Ganni');
    expect(nameNoBrand('Silk shirt', null)).toBe('Silk shirt');
  });

  it('names a piece in a sentence', () => {
    expect(theName('Camel wool shacket')).toBe('the camel wool shacket');
    expect(theName('her black flats')).toBe('her black flats');
    expect(anchorName('Ganni rust slip dress', 'Ganni')).toBe('rust slip dress');
  });
});

describe('the rack', () => {
  it('orders rows by the formula, stable inside a role', () => {
    const rows = [
      row('a', 'Bag', 'exclamation'),
      row('b', 'Coat', 'anchor'),
      row('c', 'Tee', 'canvas'),
      row('d', 'Jeans', 'canvas'),
      row('e', 'Scarf', null),
    ];
    expect(orderRack(rows).map((r) => r.key)).toEqual(['c', 'd', 'b', 'a', 'e']);
  });

  it('mints proposal keys the server accepts', () => {
    const key = newProposalKey();
    expect(isProposalKey(key)).toBe(true);
    expect(isProposalKey('11111111-1111-4111-8111-111111111111')).toBe(false);
  });

  const base: RackState = {
    rows: [row('tee', 'Cream tee', 'canvas'), row('jeans', 'White wide-leg trouser', 'anchor')],
    edits: {},
    styling: {},
  };

  // Annie, 1 Dec: a swap by her own hand leaves no trace; one Robes made keeps its record.
  it('a hand swap keeps no record of what it replaced, whatever key it was filed under', () => {
    const robes = applyAsk(base, {
      swaps: [
        { key: 'tee', to: { pieceId: 'knit', name: 'Grey knit', category: 'Tops', brand: null } },
      ],
      back: [],
      styled: [],
    });
    expect(Object.keys(robes.edits)).toEqual(['knit']);
    const hand = applyAsk(robes, {
      swaps: [
        {
          key: 'jeans',
          to: { pieceId: 'skirt', name: 'Midi skirt', category: 'Bottoms', brand: null },
        },
      ],
      back: [],
      styled: [],
    });
    expect(Object.keys(hand.edits).sort()).toEqual(['knit', 'skirt']);
    // Robes' own swap keeps its record; hers leaves none.
    expect(Object.keys(withoutTrace(robes, hand, 'jeans').edits)).toEqual(['knit']);
  });

  it('an add is a new row at the foot of the rack, and nothing is taken off for it', () => {
    const next = applyAsk(
      base,
      {
        swaps: [],
        adds: [
          { pieceId: 'flats', name: 'Taupe mesh ballet flats', category: 'Shoes', brand: null },
          {
            proposal: {
              name: 'Black slingback heels',
              category: 'Shoes',
              color: '',
              brand: 'Aeyde',
              retailerHint: 'aeyde.com',
              pricePoint: '€295',
            },
          },
        ],
        back: [],
        styled: [],
      },
      () => 'p-heels001',
    );
    expect(next.rows.map((r) => r.key)).toEqual(['tee', 'jeans', 'flats', 'p-heels001']);
    expect(next.rows[2]).toMatchObject({ pieceId: 'flats', role: null, proposal: null });
    expect(next.rows[3]?.proposal).toMatchObject({
      name: 'Black slingback heels',
      brand: 'Aeyde',
      retailerHint: 'aeyde.com',
      pricePoint: '€295',
      wishlisted: false,
    });
    // Nothing was swapped, so nothing reads as changed.
    expect(changedKeys(next)).toEqual([]);
    // A piece already on the look is not added twice.
    const again = applyAsk(next, {
      swaps: [],
      adds: [{ pieceId: 'flats', name: 'Taupe mesh ballet flats', category: 'Shoes', brand: null }],
      back: [],
      styled: [],
    });
    expect(again.rows).toHaveLength(4);
  });

  it('swaps a row for her piece and remembers the original', () => {
    const edit: AskEdit = {
      swaps: [
        {
          key: 'jeans',
          to: { pieceId: 'dark', name: 'Dark straight jean', category: 'Bottoms', brand: null },
        },
      ],
      back: [],
      styled: [],
    };
    const next = applyAsk(base, edit);
    expect(next.rows.map((r) => r.key)).toEqual(['tee', 'dark']);
    expect(next.rows[1]?.role).toBe('anchor');
    expect(rowNote(next, 'dark')).toEqual({ kind: 'was', name: 'White wide-leg trouser' });
    expect(changedKeys(next)).toEqual(['dark']);
  });

  it('a swap keeps the piece’s subcategory, so the rack’s eyebrow reads the sheet', () => {
    const next = applyAsk(base, {
      swaps: [
        {
          key: 'tee',
          to: {
            pieceId: 'knit',
            name: 'Grey jumper',
            category: 'Tops',
            categoryL2: 'Jumpers & sweaters',
            brand: 'COS',
          },
        },
      ],
      back: [],
      styled: [],
    });
    expect(next.rows[0]).toMatchObject({ key: 'knit', categoryL2: 'Jumpers & sweaters' });
    // A target without one (an older server) still lands, read from its stored category.
    const old = applyAsk(base, {
      swaps: [{ key: 'tee', to: { pieceId: 'old', name: 'Tee', category: 'Tops', brand: null } }],
      back: [],
      styled: [],
    });
    expect(old.rows[0]?.categoryL2).toBeNull();
  });

  it('a second change on a row keeps the first original; back restores it', () => {
    let s = applyAsk(base, {
      swaps: [
        {
          key: 'jeans',
          to: { pieceId: 'dark', name: 'Dark jean', category: 'Bottoms', brand: null },
        },
      ],
      back: [],
      styled: [],
    });
    s = applyAsk(
      s,
      {
        swaps: [
          {
            key: 'dark',
            to: {
              proposal: {
                name: 'Black cigarette trouser',
                category: 'Bottoms',
                color: 'black',
                brand: 'Toteme',
                retailerHint: 'toteme.com',
                pricePoint: '€290',
              },
            },
          },
        ],
        back: [],
        styled: [],
      },
      () => 'p-abcd1234',
    );
    expect(s.rows[1]).toMatchObject({ key: 'p-abcd1234', pieceId: null, role: 'anchor' });
    expect(s.rows[1]?.proposal).toMatchObject({ brand: 'Toteme', wishlisted: false });
    expect(rowNote(s, 'p-abcd1234')).toEqual({ kind: 'was', name: 'White wide-leg trouser' });

    const back = applyAsk(s, { swaps: [], back: [], backAll: true, styled: [] });
    expect(back.rows.map((r) => r.key)).toEqual(['tee', 'jeans']);
    expect(rowNote(back, 'jeans')).toEqual({ kind: 'back' });
    expect(changedKeys(back)).toEqual([]);
  });

  it('never puts the same piece on twice, and keeps styling per row', () => {
    const s = applyAsk(base, {
      swaps: [
        { key: 'jeans', to: { pieceId: 'tee', name: 'Cream tee', category: 'Tops', brand: null } },
      ],
      back: [],
      styled: [
        { key: 'tee', note: 'tucked at the front' },
        { key: 'nope', note: 'x' },
      ],
    });
    expect(s.rows.map((r) => r.key)).toEqual(['tee', 'jeans']);
    expect(s.styling).toEqual({ tee: 'tucked at the front' });
    expect(rackSignature(s)).toBe('jeans;tee~tucked at the front');
  });
});

describe('the day of an ask', () => {
  // 2026-10-15 is a Thursday.
  const today = '2026-10-15';
  it('says when, and reads the forecast', () => {
    expect(askWhen('2026-10-16', today)).toEqual({ kind: 'tomorrow' });
    expect(askWhen('2026-10-17', today)).toEqual({ kind: 'weekday', weekday: 6 });
    expect(askWhen('2026-10-23', today)).toEqual({ kind: 'next', weekday: 5 });
    expect(askWhen('2026-11-30', today)).toEqual({ kind: 'date', iso: '2026-11-30' });
    expect(forecastWord({ code: 61, tmax: 14 })).toBe('raining');
    expect(forecastWord({ code: 0, tmax: 27 })).toBe('hot');
    expect(forecastWord({ code: 3, tmax: 8 })).toBe('cold');
    expect(forecastWord({ code: 1, tmax: 19 })).toBe('sunny');
    expect(forecastWord({ code: 3, tmax: 14 })).toBe('cool');
    expect(forecastWord({ code: 3, tmax: 18 })).toBe('mild');
  });
});

describe('keep or pass', () => {
  it('lands looks behind the top card, keeps, passes and undoes a pass', () => {
    let d = deckReduce(emptyDeck(), { type: 'land', ids: ['a'] });
    d = deckReduce(d, { type: 'land', ids: ['a', 'b', 'c'] });
    expect(d.order).toEqual(['a', 'b', 'c']);
    d = deckReduce(d, { type: 'keep', id: 'a' });
    d = deckReduce(d, { type: 'pass', id: 'b' });
    expect(deckTop(d)).toBe('c');
    d = deckReduce(d, { type: 'undo', id: 'b' });
    expect(deckTop(d)).toBe('b');
    expect(d.passed).toEqual([]);
    expect(deckReduce(d, { type: 'keep', id: 'c' })).toBe(d);
    d = deckReduce(deckReduce(d, { type: 'keep', id: 'b' }), { type: 'keep', id: 'c' });
    expect(d.kept).toEqual(['a', 'b', 'c']);
    expect(deckTop(d)).toBeNull();
  });
});

describe('the frame key', () => {
  it('is order-free and changes with the rack or how a piece is worn', () => {
    const a = frameKey(['x', 'y'], [{ name: 'Mules', brand: 'Toteme' }], {});
    expect(frameKey(['y', 'x'], [{ name: 'Mules', brand: 'Toteme' }], {})).toBe(a);
    expect(frameKey(['x'], [{ name: 'Mules', brand: 'Toteme' }], {})).not.toBe(a);
    expect(frameKey(['x', 'y'], [{ name: 'Mules', brand: 'Toteme' }], { x: 'tucked' })).not.toBe(a);
    // How a proposed piece is worn counts too (19 Nov: a note on a proposed coat drew nothing),
    // and a proposal with no note keys as it always has.
    const coat = { name: 'Wool coat', brand: 'COS', key: 'p-coat' };
    const bare = frameKey(['x'], [coat], {});
    expect(frameKey(['x'], [{ name: 'Wool coat', brand: 'COS' }], {})).toBe(bare);
    expect(frameKey(['x'], [coat], { 'p-coat': 'worn open over the hoodie' })).not.toBe(bare);
    expect(a).toMatch(/^[0-9a-z]{14}$/);
  });

  it('changes with her picture note, and reads as before without one', () => {
    const a = frameKey(['x'], [], {});
    expect(frameKey(['x'], [], {}, null)).toBe(a);
    expect(frameKey(['x'], [], {}, '  ')).toBe(a);
    const noted = frameKey(['x'], [], {}, 'sleeves rolled up');
    expect(noted).not.toBe(a);
    expect(frameKey(['x'], [], {}, ' sleeves rolled up ')).toBe(noted);
    expect(noted).toMatch(/^[0-9a-z]{14}$/);
  });
});

describe('a draft’s started line', () => {
  it('reads today, a weekday, or the date', () => {
    expect(startedLabel('2026-10-15T09:00:00Z', '2026-10-15', 'UTC')).toBe('today');
    expect(startedLabel('2026-10-13T09:00:00Z', '2026-10-15', 'UTC')).toBe('Tuesday');
    expect(startedLabel('2026-10-01T09:00:00Z', '2026-10-15', 'UTC')).toBe('1 Oct');
  });
});

describe('the Saved tab’s sort', () => {
  const a = { name: 'Brunch', createdAt: '2026-10-01T00:00:00Z', lastWornOn: '2026-10-10' };
  const b = { name: 'Archive', createdAt: '2026-10-05T00:00:00Z', lastWornOn: null };
  const c = { name: 'Cocktails', createdAt: '2026-10-03T00:00:00Z', lastWornOn: '2026-10-12' };
  it('sorts newest, last worn and by name', () => {
    expect(sortLooks([a, b, c], 'newest').map((l) => l.name)).toEqual([
      'Archive',
      'Cocktails',
      'Brunch',
    ]);
    expect(sortLooks([a, b, c], 'lastWorn').map((l) => l.name)).toEqual([
      'Cocktails',
      'Brunch',
      'Archive',
    ]);
    expect(sortLooks([a, b, c], 'name').map((l) => l.name)).toEqual([
      'Archive',
      'Brunch',
      'Cocktails',
    ]);
  });
  it('lists the menu in beta’s order: Last worn, Newest, Name', () => {
    expect(SORTS).toEqual(['lastWorn', 'newest', 'name']);
  });
});

describe('the Shop toggle (balance)', () => {
  it('rests off once she has a wardrobe, on when there is nothing else to style from', () => {
    expect(defaultBalance(0)).toBe('mix');
    expect(defaultBalance(1)).toBe('owned');
  });

  it('rests on her wardrobe once she owns a piece, on Shop while she owns none', () => {
    expect(defaultSources(3)).toEqual({ wardrobe: true, shop: false });
    expect(defaultSources(0)).toEqual({ wardrobe: false, shop: true });
  });

  it('maps the two sources to owned, mix or new', () => {
    expect(sourceBalance({ wardrobe: true, shop: false })).toBe('owned');
    expect(sourceBalance({ wardrobe: true, shop: true })).toBe('mix');
    expect(sourceBalance({ wardrobe: false, shop: true })).toBe('new');
  });

  it('keeps one source on: turning off the only one turns the other on', () => {
    const wardrobe = { wardrobe: true, shop: false };
    expect(toggleSource(wardrobe, 'shop', 3)).toEqual({ wardrobe: true, shop: true });
    expect(toggleSource(wardrobe, 'wardrobe', 3)).toEqual({ wardrobe: false, shop: true });
    expect(toggleSource({ wardrobe: false, shop: true }, 'shop', 3)).toEqual(wardrobe);
    expect(toggleSource({ wardrobe: true, shop: true }, 'wardrobe', 3)).toEqual({
      wardrobe: false,
      shop: true,
    });
  });

  it('leaves Shop on while her wardrobe is empty, whichever toggle she taps', () => {
    const empty = { wardrobe: false, shop: true };
    expect(toggleSource(empty, 'shop', 0)).toEqual(empty);
    expect(toggleSource(empty, 'wardrobe', 0)).toEqual(empty);
  });

  it("reads a proposal's price point as a wish's price, or files none", () => {
    expect(priceFromPoint('€120')).toEqual({ price: 120, currency: 'EUR' });
    expect(priceFromPoint('£ 85.50')).toEqual({ price: 85.5, currency: 'GBP' });
    expect(priceFromPoint('$200')).toEqual({ price: 200, currency: 'USD' });
    expect(priceFromPoint('about 90 EUR')).toEqual({ price: 90, currency: 'EUR' });
    expect(priceFromPoint('investment piece')).toBeNull();
    expect(priceFromPoint('')).toBeNull();
  });
});

describe('lookFacts', () => {
  const look = {
    timesWorn: 3,
    lastWornOn: '2026-07-23',
    anchor: { label: 'Rust slip dress', brand: 'Ganni' },
  };

  it('reads the rack, the wears, the day and the piece it was styled around', () => {
    expect(lookFacts(look, 4)).toEqual({
      pieces: 4,
      timesWorn: 3,
      lastWorn: '23 Jul',
      around: 'rust slip dress',
    });
  });

  it('says nothing it cannot say: no wears means no date, no anchor means no piece', () => {
    expect(lookFacts({ timesWorn: 0, lastWornOn: '2026-07-23', anchor: null }, 2)).toEqual({
      pieces: 2,
      timesWorn: 0,
      lastWorn: null,
      around: null,
    });
    expect(lookFacts({ timesWorn: 1, lastWornOn: null }, 1).lastWorn).toBeNull();
  });
});

describe('pinnedFor', () => {
  it('names the first day from her today on, the month from the table', () => {
    expect(pinnedFor(['2026-09-29', '2026-10-01', '2026-09-27'], '2026-09-28')).toBe(
      'Tuesday 29 Sep',
    );
    expect(pinnedFor(['2026-09-28'], '2026-09-28')).toBe('Monday 28 Sep');
  });

  it('says nothing once every pinned day has gone by', () => {
    expect(pinnedFor(['2026-09-27'], '2026-09-28')).toBeNull();
    expect(pinnedFor([], '2026-09-28')).toBeNull();
  });
});

describe('the Add-a-look picker', () => {
  const a = { name: 'Brunch', lastWornOn: '2026-10-10', pieces: [] };
  const b = { name: 'Archive', lastWornOn: null, pieces: [] };
  const c = { name: 'Cocktails', lastWornOn: '2026-10-12', pieces: [] };
  it('orders by last worn, the never-worn at the end, and turns round', () => {
    expect(pickerOrder([a, b, c], true).map((l) => l.name)).toEqual([
      'Cocktails',
      'Brunch',
      'Archive',
    ]);
    expect(pickerOrder([a, b, c], false).map((l) => l.name)).toEqual([
      'Archive',
      'Brunch',
      'Cocktails',
    ]);
  });
  it('finds a look by its name or a piece', () => {
    const look = {
      name: 'Office armour',
      pieces: [{ piece: { label: 'Wool blazer', brand: 'Toteme' } }],
    };
    expect(lookMatches(look, '')).toBe(true);
    expect(lookMatches(look, 'ARMOUR')).toBe(true);
    expect(lookMatches(look, 'blazer')).toBe(true);
    expect(lookMatches(look, 'totê')).toBe(false);
    expect(lookMatches(look, 'toteme')).toBe(true);
    expect(lookMatches(look, 'sandals')).toBe(false);
  });
});

describe('lookLine', () => {
  const p = (label: string) => ({ piece: { label } });
  it('reads Robes’ note, else names the pieces', () => {
    expect(lookLine({ note: 'Soft tailoring. Easy shoes. A sharp bag. More.', pieces: [] })).toBe(
      'Soft tailoring. Easy shoes. A sharp bag.',
    );
    expect(
      lookLine({ note: null, pieces: [p('Camel coat'), p('Straight jeans'), p('Loafers')] }),
    ).toBe('Camel coat, Straight jeans and Loafers');
    expect(lookLine({ note: null, pieces: [p('Camel coat')] })).toBe('Camel coat');
    expect(lookLine({ note: null, pieces: [] })).toBe('');
  });
});

describe('proposalOf (plan 2026-12-10, S4)', () => {
  it('fills a piece to find to the stored shape, keyed as asked', () => {
    expect(proposalOf({ name: 'Loafers', category: 'Shoes' }, 'p-abcd1234')).toEqual({
      key: 'p-abcd1234',
      name: 'Loafers',
      category: 'Shoes',
      color: '',
      brand: '',
      retailerHint: '',
      pricePoint: '',
      role: null,
      wishlisted: false,
      wishlistItemId: null,
    });
  });

  it('marks a wish as already hers to find, and carries a shop page and picture only when set', () => {
    const p = proposalOf({
      name: 'Silk scarf',
      category: 'Accessories',
      brand: 'Toteme',
      role: 'exclamation',
      wishlistItemId: '88888888-8888-4888-8888-888888888888',
      url: 'https://shop.example/scarf',
      picture: null,
    });
    expect(p).toMatchObject({
      brand: 'Toteme',
      role: 'exclamation',
      wishlisted: true,
      wishlistItemId: '88888888-8888-4888-8888-888888888888',
      url: 'https://shop.example/scarf',
    });
    expect('picture' in p).toBe(false);
    expect(p.key).toMatch(/^p-[a-z0-9]{8}$/);
  });
});
