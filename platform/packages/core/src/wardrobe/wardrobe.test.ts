import { describe, expect, it } from 'vitest';
import {
  countByCategory,
  defaultLayout,
  matchesSearch,
  nameWithoutBrand,
  pastedShop,
  pieceEyebrow,
  rankCategories,
  seasonBandOn,
  shopAddress,
  shopName,
} from './index';

describe('the piece card', () => {
  it('opens on the list on a phone and the grid on the web', () => {
    expect(defaultLayout(true)).toBe('list');
    expect(defaultLayout(false)).toBe('grid');
  });

  it('reads Category · Brand, the sheet category when the type is known', () => {
    expect(
      pieceEyebrow({ category: 'Tops', categoryL2: 'Shirts & blouses', brand: 'COS' }),
    ).toEqual({ category: 'Tops', brand: 'COS' });
    expect(pieceEyebrow({ category: 'Outerwear', categoryL2: null, brand: '  ' })).toEqual({
      category: 'Outerwear',
      brand: null,
    });
  });

  it('keeps the brand out of the name', () => {
    expect(nameWithoutBrand('COS Wool coat', 'COS')).toBe('Wool coat');
    expect(nameWithoutBrand('Wool coat', 'COS')).toBe('Wool coat');
    expect(nameWithoutBrand('COS', 'COS')).toBe('COS');
    expect(nameWithoutBrand('Cosy jumper', null)).toBe('Cosy jumper');
  });

  it('ranks the category tabs by pieces, ties in the canonical order', () => {
    expect(
      rankCategories([
        { category: 'Shoes', count: 2 },
        { category: 'Tops', count: 2 },
        { category: 'Bottoms', count: 5 },
        { category: 'Bags', count: 0 },
        { category: 'Nonsense', count: 9 },
      ]),
    ).toEqual(['Bottoms', 'Tops', 'Shoes']);
    expect(
      countByCategory([{ category: 'Tops' }, { category: 'Tops' }, { category: 'Bags' }]),
    ).toEqual([
      { category: 'Tops', count: 2 },
      { category: 'Bags', count: 1 },
    ]);
  });
});

describe('formatPrice', () => {
  it('prints a wish’s price, and nothing without one', async () => {
    const { formatPrice } = await import('./index');
    expect(formatPrice(27.95, 'EUR')).toBe('€27.95');
    expect(formatPrice(40, 'GBP')).toBe('£40');
    expect(formatPrice(null, 'EUR')).toBeNull();
    // Each dollar as its own country writes it (home country, 14 Dec).
    expect(formatPrice(89, 'USD')).toBe('$89');
    expect(formatPrice(89, 'AUD')).toBe('$89');
    expect(formatPrice(89, 'CAD')).toBe('$89');
    expect(formatPrice(89, 'NZD')).toBe('$89');
    expect(formatPrice(89, 'GBP')).toBe('£89');
    expect(formatPrice(0, 'EUR')).toBeNull();
  });
});

describe('the Price drawer', () => {
  it('opens on the currency of the device’s region, euro otherwise', async () => {
    const { currencyForLocale, isPriceCurrency } = await import('./index');
    expect(currencyForLocale('en-GB')).toBe('GBP');
    expect(currencyForLocale('en_GB')).toBe('GBP');
    expect(currencyForLocale('en-US')).toBe('USD');
    expect(currencyForLocale('zh-Hant-US')).toBe('USD');
    expect(currencyForLocale('en-AU')).toBe('AUD');
    expect(currencyForLocale('en-NZ')).toBe('NZD');
    expect(currencyForLocale('en-CA')).toBe('CAD');
    expect(currencyForLocale('en-IE')).toBe('EUR');
    expect(currencyForLocale('fr')).toBe('EUR');
    expect(currencyForLocale(undefined)).toBe('EUR');
    expect(isPriceCurrency('GBP')).toBe(true);
    expect(isPriceCurrency('JPY')).toBe(false);
    expect(isPriceCurrency(null)).toBe(false);
  });

  it('reads a price as she types it, and nothing that isn’t one', async () => {
    const { parsePriceInput } = await import('./index');
    expect(parsePriceInput('89.99')).toBe(89.99);
    expect(parsePriceInput('89,99')).toBe(89.99);
    expect(parsePriceInput('1,200')).toBe(1200);
    expect(parsePriceInput('1,200.50')).toBe(1200.5);
    expect(parsePriceInput(' € 340 ')).toBe(340);
    expect(parsePriceInput('')).toBeNull();
    expect(parsePriceInput('-5')).toBeNull();
    expect(parsePriceInput('ten')).toBeNull();
    expect(parsePriceInput('1.2.3')).toBeNull();
    expect(parsePriceInput('99999999')).toBeNull();
  });
});

describe('suggestPieceName', () => {
  it('offers the colour and the leaf of the category', async () => {
    const { suggestPieceName } = await import('./index');
    expect(
      suggestPieceName({
        colourName: 'Navy',
        categoryL2: 'Jumpers & sweaters',
        categoryL3: 'Crew neck jumper',
      }),
    ).toBe('Navy crew neck jumper');
    expect(suggestPieceName({ categoryL2: 'Coats', categoryL3: null })).toBe('Coats');
    expect(suggestPieceName({ colourName: 'Navy' })).toBeNull();
    expect(suggestPieceName({})).toBeNull();
  });
});

describe('the season in force', () => {
  it('reads April to September as spring/summer, the rest as autumn/winter (beta)', () => {
    expect(seasonBandOn('2026-03-31')).toBe('autumn_winter');
    expect(seasonBandOn('2026-04-01')).toBe('spring_summer');
    expect(seasonBandOn('2026-09-30')).toBe('spring_summer');
    expect(seasonBandOn('2026-10-01')).toBe('autumn_winter');
    expect(seasonBandOn('2027-01-15')).toBe('autumn_winter');
  });
});

// Her search (Robes MVP 3b): the words anywhere in the name, brand, shop or category, any case.
describe('matchesSearch', () => {
  const coat = { label: 'Camel wool coat', brand: 'Toteme', categoryL2: 'Coats' };
  it('finds the words in the name, the brand or the category, in any case', () => {
    expect(matchesSearch(coat, 'WOOL')).toBe(true);
    expect(matchesSearch(coat, 'toteme')).toBe(true);
    expect(matchesSearch(coat, 'coats')).toBe(true);
    expect(matchesSearch({ label: 'Loafers', sourceLabel: 'Net-a-Porter' }, 'porter')).toBe(true);
  });
  it('lets everything through with no words, and nothing that holds none of them', () => {
    expect(matchesSearch(coat, '  ')).toBe(true);
    expect(matchesSearch(coat, 'scarf')).toBe(false);
  });
});

describe('shopName', () => {
  it('names the shop by its link, without www', () => {
    expect(shopName('https://www.freemans.com/skirt?x=1')).toBe('freemans.com');
    expect(shopName('https://uk.sezane.com/product')).toBe('uk.sezane.com');
    expect(shopName(null)).toBeNull();
    expect(shopName('not a link')).toBeNull();
    expect(shopName('javascript:alert(1)')).toBeNull();
  });
});

describe('shopAddress', () => {
  it('names the shop by its main web address', () => {
    expect(shopAddress('https://www.dior.com/en_ie/fashion/products/x')).toBe('www.dior.com');
    expect(shopAddress('https://dior.com/x')).toBe('www.dior.com');
    expect(shopAddress('https://www.sizeofficial.ie/product/x')).toBe('www.sizeofficial.ie');
    expect(shopAddress('https://www.marksandspencer.co.uk/x')).toBe('www.marksandspencer.co.uk');
    expect(shopAddress('https://marksandspencer.co.uk/x')).toBe('www.marksandspencer.co.uk');
  });
  it('keeps a subdomain the shop uses', () => {
    expect(shopAddress('https://www2.hm.com/en_gb/x')).toBe('www2.hm.com');
  });
  it('is nothing without a web link', () => {
    expect(shopAddress('not a link')).toBeNull();
    expect(shopAddress(null)).toBeNull();
  });
});

describe('pastedShop', () => {
  it('reads the shop from a link as she pasted it', () => {
    expect(pastedShop(' dior.com/en_ie/x ')).toEqual({
      domain: 'dior.com',
      address: 'www.dior.com',
    });
    expect(pastedShop('https://www.cos.com/en-ie/x')).toEqual({
      domain: 'cos.com',
      address: 'www.cos.com',
    });
    expect(pastedShop('')).toBeNull();
  });
});
