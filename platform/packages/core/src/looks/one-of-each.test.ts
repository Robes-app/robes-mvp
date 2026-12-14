import { describe, expect, it } from 'vitest';
import { oneOfEach, type RackItem, sameItem, slotOf } from './one-of-each';

const item = (o: Partial<RackItem> & { name: string }): RackItem => ({
  pieceId: null,
  category: 'Other',
  ...o,
});
const names = (rows: RackItem[]) => oneOfEach(rows, (r) => r).map((r) => r.name);

describe('slotOf', () => {
  it('reads the stored category first, and a bag or shoe filed loosely from its name', () => {
    expect(slotOf({ name: 'Black leather tote', category: 'Bags' })).toBe('Bags');
    expect(slotOf({ name: 'Loewe Puzzle bag', category: 'Accessories' })).toBe('Bags');
    expect(slotOf({ name: 'Slingback pumps', category: 'Other' })).toBe('Shoes');
    expect(slotOf({ name: 'Wide-leg trousers', category: 'Bottoms' })).toBe('Bottoms');
    // A stored category that is not a slot is never second-guessed by the name.
    expect(slotOf({ name: 'Bag-strap blazer', category: 'Outerwear' })).toBeNull();
    expect(slotOf({ name: 'Gold hoops', category: 'Accessories' })).toBeNull();
    expect(slotOf({ name: 'Cream knit', category: 'Tops' })).toBeNull();
  });
});

describe('sameItem', () => {
  it('matches her pieces by id alone', () => {
    expect(sameItem(item({ pieceId: 'a', name: 'Tee' }), item({ pieceId: 'a', name: 'T' }))).toBe(
      true,
    );
    expect(sameItem(item({ pieceId: 'a', name: 'Tee' }), item({ pieceId: 'b', name: 'Tee' }))).toBe(
      false,
    );
  });

  it('matches proposals by name and category, brand, case and accents aside', () => {
    expect(
      sameItem(
        item({ name: 'Loewe Puzzle bag', brand: 'Loewe', category: 'Bags' }),
        item({ name: 'puzzle  bag', brand: 'Loewe', category: 'Accessories' }),
      ),
    ).toBe(true);
    expect(
      sameItem(
        item({ name: 'Sézane top', category: 'Tops' }),
        item({ name: 'Sezane top', category: 'Tops' }),
      ),
    ).toBe(true);
    expect(
      sameItem(
        item({ name: 'Black top', category: 'Tops' }),
        item({ name: 'Black top', category: 'Bottoms' }),
      ),
    ).toBe(false);
  });

  it('matches two proposals the Shop found as one product, or one wish', () => {
    expect(
      sameItem(
        item({ name: 'Puzzle bag', url: 'https://buy.trychannel3.com/p/123/#top' }),
        item({ name: 'Small puzzle bag', url: 'https://BUY.trychannel3.com/p/123/' }),
      ),
    ).toBe(true);
    expect(
      sameItem(
        item({ name: 'Puzzle bag', url: 'https://buy.trychannel3.com/p/123' }),
        item({ name: 'Hammock bag', url: 'https://buy.trychannel3.com/p/456' }),
      ),
    ).toBe(false);
    expect(
      sameItem(
        item({ name: 'Cami', wishlistItemId: 'w1' }),
        item({ name: 'Silk cami', wishlistItemId: 'w1' }),
      ),
    ).toBe(true);
  });

  it('matches a proposal that repeats her own piece by name', () => {
    expect(
      sameItem(
        item({ pieceId: 'a', name: 'Camel coat', category: 'Outerwear' }),
        item({ name: 'Camel coat', category: 'Other' }),
      ),
    ).toBe(true);
  });
});

describe('oneOfEach', () => {
  it('keeps one of two identical proposed bags (tester, 1 Dec)', () => {
    const bag = { name: 'Loewe Puzzle bag', brand: 'Loewe', category: 'Bags' };
    expect(names([item({ name: 'Cream knit', category: 'Tops' }), item(bag), item(bag)])).toEqual([
      'Cream knit',
      'Loewe Puzzle bag',
    ]);
  });

  it('keeps one bag, one pair of shoes, one bottom and one dress, in the order given', () => {
    expect(
      names([
        item({ name: 'Tan loafers', category: 'Shoes' }),
        item({ name: 'Loewe Puzzle bag', category: 'Bags' }),
        item({ name: 'Black ballet flats', category: 'Shoes' }),
        item({ name: 'Raffia tote bag', category: 'Accessories' }),
        item({ name: 'Wide-leg trousers', category: 'Bottoms' }),
        item({ name: 'Denim skirt', category: 'Bottoms' }),
        item({ name: 'Gold hoops', category: 'Accessories' }),
        item({ name: 'Silk scarf', category: 'Accessories' }),
        item({ name: 'Ivory shirt', category: 'Tops' }),
        item({ name: 'Cardigan', category: 'Tops' }),
      ]),
    ).toEqual([
      'Tan loafers',
      'Loewe Puzzle bag',
      'Wide-leg trousers',
      'Gold hoops',
      'Silk scarf',
      'Ivory shirt',
      'Cardigan',
    ]);
  });

  it('her piece holds its slot over a proposal listed before it, and is never dropped for one', () => {
    expect(
      names([
        item({ name: 'Loewe Puzzle bag', category: 'Bags' }),
        item({ pieceId: 'p1', name: 'My black tote', category: 'Bags' }),
        item({ pieceId: 'p2', name: 'My red clutch', category: 'Bags' }),
      ]),
    ).toEqual(['My black tote', 'My red clutch']);
  });

  it('keeps her piece once by id', () => {
    expect(
      names([
        item({ pieceId: 'p1', name: 'Camel coat', category: 'Outerwear' }),
        item({ pieceId: 'p1', name: 'Camel coat', category: 'Outerwear' }),
      ]),
    ).toEqual(['Camel coat']);
  });

  it('the wish a draft started from holds its slot over another proposal', () => {
    expect(
      names([
        item({ name: 'Hammock bag', category: 'Bags' }),
        item({ name: 'Puzzle bag', category: 'Bags', anchor: true }),
      ]),
    ).toEqual(['Puzzle bag']);
  });

  it('collapses two proposals the Shop matched to one product', () => {
    expect(
      names([
        item({ name: 'Silk scarf', category: 'Accessories', url: 'https://shop.example/s/1' }),
        item({ name: 'Printed scarf', category: 'Accessories', url: 'https://shop.example/s/1' }),
      ]),
    ).toEqual(['Silk scarf']);
  });

  it('reads any row shape through its view', () => {
    const rows = [
      { key: 'a', p: { title: 'Puzzle bag', kind: 'Bags' } },
      { key: 'b', p: { title: 'Puzzle bag', kind: 'Bags' } },
    ];
    expect(
      oneOfEach(rows, (r) => ({ pieceId: null, name: r.p.title, category: r.p.kind })).map(
        (r) => r.key,
      ),
    ).toEqual(['a']);
  });
});

// Abby, 12 Dec 2026: a draft drew her dress with her skirt and a vest.
describe('oneOfEach: a dress or a bottom', () => {
  const dress = item({
    pieceId: 'd',
    name: 'Black camisole top with fish embroidery',
    category: 'Dresses',
  });
  const skirt = item({ pieceId: 's', name: 'Beige wrap mini skirt', category: 'Bottoms' });
  const vest = item({ pieceId: 'v', name: 'Cream knit button-up vest', category: 'Tops' });

  it('keeps her dress over her skirt, whichever is listed first', () => {
    expect(names([skirt, dress, vest])).toEqual([dress.name, vest.name]);
    expect(names([dress, skirt, vest])).toEqual([dress.name, vest.name]);
  });

  it('keeps the bottom when the look is built around it', () => {
    expect(names([dress, { ...skirt, anchor: true }, vest])).toEqual([skirt.name, vest.name]);
  });

  it('drops a proposed bottom beside her dress, and a proposed dress beside her bottom', () => {
    const trousers = item({ name: 'Black wide-leg trousers', category: 'Bottoms' });
    const slip = item({ name: 'Silk slip dress', category: 'Dresses' });
    expect(names([trousers, dress])).toEqual([dress.name]);
    expect(names([slip, skirt])).toEqual([skirt.name]);
  });

  it('still keeps a top over a dress, and a bottom with a top', () => {
    expect(names([vest, skirt])).toEqual([vest.name, skirt.name]);
  });
});
