import { describe, expect, it } from 'vitest';
import {
  arrangeShop,
  brandKey,
  marketFor,
  onTopic,
  priceCeiling,
  pricePoint,
  SHOP_ASK_MAX,
  shopAsk,
  shopLink,
  shopPicture,
  shopSend,
  topCeiling,
  wishAction,
} from './index';

describe('marketFor', () => {
  it('follows her currency', () => {
    expect(marketFor('GBP', 'Europe/London')).toEqual({ country: 'GB', currency: 'GBP' });
    expect(marketFor('AUD', 'Australia/Sydney')).toEqual({ country: 'AU', currency: 'AUD' });
  });
  it('names a euro country from her timezone, else all of Europe', () => {
    expect(marketFor('EUR', 'Europe/Dublin')).toEqual({ country: 'IE', currency: 'EUR' });
    expect(marketFor('EUR', 'Europe/Lisbon')).toEqual({ country: 'EU', currency: 'EUR' });
  });
  it('reads an unknown currency as the euro', () => {
    expect(marketFor('JPY', 'Asia/Tokyo')).toEqual({ country: 'EU', currency: 'EUR' });
    expect(marketFor(null, null)).toEqual({ country: 'EU', currency: 'EUR' });
  });
});

describe('priceCeiling', () => {
  it('keeps a bag within what her year buys', () => {
    expect(priceCeiling('under_500', 'Bags', 'EUR')).toBe(125);
    expect(priceCeiling('500_1500', 'Bags', 'EUR')).toBe(375);
    expect(priceCeiling('1500_5000', 'Bags', 'EUR')).toBe(1250);
    expect(priceCeiling('5000_plus', 'Bags', 'EUR')).toBe(3000);
  });
  it('never lets a €5,000 bag through at any level', () => {
    for (const level of ['under_500', '500_1500', '1500_5000', '5000_plus']) {
      expect(topCeiling(level, 'EUR')).toBeLessThan(5000);
    }
  });
  it('falls back to the second band without a level', () => {
    expect(priceCeiling(null, 'Tops', 'EUR')).toBe(priceCeiling('500_1500', 'Tops', 'EUR'));
    expect(priceCeiling('nonsense', 'Tops', 'EUR')).toBe(120);
  });
  it('scales to her currency', () => {
    expect(priceCeiling('under_500', 'Bags', 'GBP')).toBe(105);
    expect(priceCeiling('under_500', 'Bags', 'AUD')).toBe(205);
  });
  it('asks the catalogue for the highest ceiling', () => {
    expect(topCeiling('under_500', 'EUR')).toBe(125);
  });
});

describe('brandKey', () => {
  it('matches two spellings of a brand', () => {
    expect(brandKey('Sézane')).toBe(brandKey('sezane'));
    expect(brandKey('Me+Em')).toBe(brandKey('Me + Em'));
    expect(brandKey('& Other Stories')).toBe(brandKey('And Other Stories'));
  });
});

describe('arrangeShop', () => {
  const item = (id: string, brand: string | null, price: number, category = 'Tops' as const) => ({
    id,
    brand,
    category,
    price,
  });
  const opts = { level: 'under_500', currency: 'EUR' as const, brands: ['Sézane', 'COS'] };

  it('leads with the brands she named, in the catalogue order', () => {
    const out = arrangeShop(
      [
        item('a', 'Zara', 20),
        item('b', 'COS', 35),
        item('c', 'Mango', 30),
        item('d', 'Sezane', 40),
      ],
      opts,
    );
    expect(out.map((x) => x.id)).toEqual(['b', 'd', 'a', 'c']);
  });
  it('drops what is above its own category ceiling', () => {
    const out = arrangeShop(
      [item('top', 'COS', 41), item('bag', 'COS', 120, 'Bags' as never), item('free', 'COS', 0)],
      opts,
    );
    expect(out.map((x) => x.id)).toEqual(['bag']);
  });
  it('shows a piece once', () => {
    expect(arrangeShop([item('a', 'COS', 20), item('a', 'COS', 20)], opts)).toHaveLength(1);
  });
  it('shows thirty at most', () => {
    const many = Array.from({ length: 50 }, (_, i) => item(`p${i}`, null, 10));
    expect(arrangeShop(many, opts)).toHaveLength(30);
  });
});

describe('onTopic', () => {
  const item = (id: string, category: 'Bags' | 'Accessories' | 'Shoes') => ({
    id,
    brand: 'Me+Em',
    category,
    price: 50,
  });
  it('keeps her brands to the category the search is about', () => {
    const hers = [item('bag', 'Bags'), item('belt', 'Accessories')];
    const all = [item('a', 'Bags'), item('b', 'Bags'), item('c', 'Shoes')];
    expect(onTopic(hers, all).map((x) => x.id)).toEqual(['bag']);
  });
  it('keeps them all when the open search found nothing', () => {
    expect(onTopic([item('belt', 'Accessories')], [])).toHaveLength(1);
  });
});

describe('shopPicture', () => {
  it('keeps an address on the catalogue CDN, without its query', () => {
    expect(shopPicture('https://cdn.trychannel3.com/abc?aid=1&mid=2')).toBe(
      'https://cdn.trychannel3.com/abc',
    );
    expect(shopPicture('https://cdn.trychannel3.com/stickers/x-v2')).toBe(
      'https://cdn.trychannel3.com/stickers/x-v2',
    );
  });
  it('reads anything else as no picture', () => {
    for (const bad of ['http://cdn.trychannel3.com/a', 'https://evil.example/a', 'nope', '', null])
      expect(shopPicture(bad)).toBeNull();
    expect(shopPicture('https://cdn.trychannel3.com/')).toBeNull();
  });
});

describe('shopAsk', () => {
  it('leads with the colour and never repeats a word the name carries', () => {
    expect(shopAsk({ name: 'Red pointed slingback pumps', colour: 'Red' })).toBe(
      'Red pointed slingback pumps',
    );
    expect(shopAsk({ name: 'Pointed slingback pumps', colour: 'red' })).toBe(
      'red Pointed slingback pumps',
    );
    expect(shopAsk({ name: 'Tweed shift dress', colour: 'Navy blue', category: 'Dresses' })).toBe(
      'Navy blue Tweed shift dress',
    );
  });
  it('adds the category and the brand when the name does not say them', () => {
    expect(shopAsk({ name: 'Slingback pumps', category: 'Shoes', brand: 'Max Mara' })).toBe(
      'Slingback pumps shoes Max Mara',
    );
    expect(shopAsk({ name: 'Max Mara tweed coat', category: 'Other', brand: 'Max Mara' })).toBe(
      'Max Mara tweed coat',
    );
  });
  it('is single-spaced, trimmed and held to what the box takes', () => {
    expect(shopAsk({ name: '  Linen   camp shirt ', colour: null, brand: ' ' })).toBe(
      'Linen camp shirt',
    );
    expect(shopAsk({ name: 'a'.repeat(200) })).toHaveLength(SHOP_ASK_MAX);
    expect(shopAsk({ name: '' })).toBe('');
  });
});

describe('shopSend', () => {
  const box = { words: '', asked: null as string | null, searching: false, min: 2 };
  it('is the faded sparkle on an empty box', () => {
    expect(shopSend(box)).toEqual({ glyph: 'spark', ready: false });
  });
  it('is the arrow, ready, for words not yet sent', () => {
    expect(shopSend({ ...box, words: 'a coat' })).toEqual({ glyph: 'arrow', ready: true });
    expect(shopSend({ ...box, words: 'a' })).toEqual({ glyph: 'arrow', ready: false });
  });
  it('rests on the search that stands and wakes when she edits it', () => {
    expect(shopSend({ ...box, words: ' a coat ', asked: 'a coat' })).toEqual({
      glyph: 'arrow',
      ready: false,
    });
    expect(shopSend({ ...box, words: 'a red coat', asked: 'a coat' }).ready).toBe(true);
  });
  it('turns while the search is out and takes no second send', () => {
    expect(shopSend({ ...box, words: 'a coat', asked: 'a coat', searching: true })).toEqual({
      glyph: 'spin',
      ready: false,
    });
  });
});

describe('wishAction', () => {
  it('shops a link, whether or not the Shop is open', () => {
    expect(wishAction({ link: true, shopOpen: true })).toBe('shop');
    expect(wishAction({ link: true, shopOpen: false })).toBe('shop');
  });
  it('finds the piece when there is no link, and never while the Shop is shut', () => {
    expect(wishAction({ link: false, shopOpen: true })).toBe('find');
    expect(wishAction({ link: false, shopOpen: false })).toBe('save');
  });
});

describe('shopLink', () => {
  it('reads a pasted product link, with or without its scheme', () => {
    expect(shopLink('https://www.dior.com/en_ie/fashion/products/x?gclid=1')).toBe(
      'https://www.dior.com/en_ie/fashion/products/x?gclid=1',
    );
    expect(shopLink('  dior.com/en_ie/fashion/products/x ')).toBe(
      'https://dior.com/en_ie/fashion/products/x',
    );
    expect(shopLink('www.zara.com/ie/en/dress-p1.html')).toBe(
      'https://www.zara.com/ie/en/dress-p1.html',
    );
  });
  it('leaves words to search', () => {
    for (const words of ['black midi skirt', 'zara.com', 'a.line', 'cos', '', 'ftp://x.com/a']) {
      expect(shopLink(words)).toBeNull();
    }
  });
});

describe('pricePoint', () => {
  it('signs each market’s currency', () => {
    expect(pricePoint(48, 'GBP')).toBe('£48');
    expect(pricePoint(62, 'EUR')).toBe('€62');
    expect(pricePoint(60, 'USD')).toBe('$60');
    expect(pricePoint(120, 'AUD')).toBe('A$120');
    expect(pricePoint(80, 'CAD')).toBe('C$80');
    expect(pricePoint(null, 'EUR')).toBe('');
  });
});
