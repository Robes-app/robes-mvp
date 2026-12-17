import type { Proposal, StylistLook } from '@robes/contracts';
import { describe, expect, it } from 'vitest';
import { comingWishes } from './coming-wishes';

const p = (over: Partial<Proposal>): Proposal =>
  ({ key: 'p-x', name: 'Ballet pump', category: 'Shoes', brand: 'M&S', ...over }) as Proposal;
const look = (proposals: Proposal[], over: Partial<StylistLook> = {}) =>
  ({ proposals, stills: {}, sent: false, ...over }) as StylistLook;
const still = '66666666-6666-4666-8666-666666666666';

describe('the pieces that join her wishlist at Send', () => {
  it('lists each piece to find once, with its picture, from the looks not yet sent', () => {
    const shop = p({ key: 'p-a', picture: 'https://cdn.test/a.jpg' });
    const own = p({ key: 'p-b', name: 'Tote', brand: 'Toteme', stillAssetId: still });
    expect(
      comingWishes([
        look([shop, own], { stills: { [still]: 'https://media.test/t.webp' } }),
        look([p({ key: 'p-c', name: ' ballet PUMP ', brand: 'm&s' })]),
      ]).map((w) => [w.proposal.name, w.image]),
    ).toEqual([
      ['Ballet pump', 'https://cdn.test/a.jpg'],
      ['Tote', 'https://media.test/t.webp'],
    ]);
  });

  it('leaves out her own wishes, pieces already filed and looks already sent', () => {
    const wish = p({ wishlistItemId: '77777777-7777-4777-8777-777777777777' });
    expect(
      comingWishes([
        look([wish, p({ name: 'Filed', wishlisted: true })]),
        look([p({ name: 'Gone' })], { sent: true }),
      ]),
    ).toEqual([]);
  });
});
