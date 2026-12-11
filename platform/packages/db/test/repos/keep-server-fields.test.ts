import { describe, expect, it } from 'vitest';
import { keepServerFields } from '../../src/repos/looks';

// A rack saved from the app keeps what only the server sets on a proposal.
describe('keepServerFields', () => {
  const stored = [
    { key: 'p-aaaa1111', name: 'Silk cami', anchor: true, wishlisted: true, wishlistItemId: 'w1' },
    { key: 'p-bbbb2222', name: 'Black mules' },
  ];
  it('keeps the anchor a wish draft was started from, and takes none from the request', () => {
    const out = keepServerFields(
      [
        { key: 'p-aaaa1111', name: 'Silk cami' },
        { key: 'p-bbbb2222', name: 'Black mules', anchor: true },
        { key: 'p-cccc3333', name: 'Gold hoops', anchor: true },
      ],
      stored,
    );
    expect(out?.map((p) => p.anchor)).toEqual([true, undefined, undefined]);
    expect(out?.[0]).toMatchObject({ wishlisted: true, wishlistItemId: 'w1' });
  });
  it('keeps a Shop piece’s picture when an older phone sends the row back without it', () => {
    const picture = 'https://cdn.trychannel3.com/a';
    const out = keepServerFields(
      [
        { key: 'p-aaaa1111', name: 'Flare jeans' },
        { key: 'p-bbbb2222', name: 'Black mules', picture: null },
      ],
      [
        { key: 'p-aaaa1111', name: 'Flare jeans', picture },
        { key: 'p-bbbb2222', name: 'Black mules', picture },
      ],
    );
    // Absent is an old build; null is the row saying it has none.
    expect(out?.[0]?.picture).toBe(picture);
    expect(out?.[1]?.picture).toBeNull();
  });
  it('keeps a stylist’s note on a piece when an older phone sends the row back without it', () => {
    const out = keepServerFields(
      [{ key: 'p-aaaa1111', name: 'Flare jeans' }],
      [{ key: 'p-aaaa1111', name: 'Flare jeans', note: 'Hem them to the ankle.' }],
    );
    expect(out?.[0]?.note).toBe('Hem them to the ankle.');
  });
});
