import { wardrobe } from '@robes/copy';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import { Linking, Pressable } from 'react-native';
import { useShopFill } from '../src/features/shop/ShopParts';
import { ShopPiece } from '../src/features/shop/ShopPiece';
import { ShopView } from '../src/features/shop/ShopView';
import { errorReply, mockFetch, renderWithApi } from './support/api';
import { mockRouter } from './support/router';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));

const copy = wardrobe.shop;
const jeans = {
  id: '4PwlxxG',
  name: 'Flare jeans',
  brand: 'COS',
  category: 'Bottoms',
  price: 89,
  currency: 'EUR',
  retailer: 'cos.com',
  url: 'https://buy.trychannel3.com/a',
  image: null,
};
const wish = {
  id: '99999999-9999-4999-8999-999999999999',
  label: 'Flare jeans',
  category: 'Bottoms',
  categoryL2: null,
  categoryL3: null,
  color: null,
  brand: 'COS',
  note: null,
  price: 89,
  currency: 'EUR',
  size: null,
  sourceUrl: jeans.url,
  sourceLabel: 'cos.com',
  image: null,
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-11-30T10:00:00.000Z',
};

const WISH_ID = wish.id;

beforeEach(() => jest.clearAllMocks());

// Shop tab design, 2 Dec: the prompt and the four starters at rest; a starter fills the box and
// searches at once; then the pieces, with no count.
test('at rest: the prompt and the starters; a starter fills the box and searches at once', async () => {
  const calls = mockFetch({ 'GET /shop/search': { items: [jeans] } });
  await renderWithApi(<ShopView />);
  expect(screen.getByText(copy.startWith)).toBeTruthy();
  for (const starter of copy.starters)
    expect(screen.getByRole('button', { name: starter })).toBeTruthy();
  expect(screen.getByLabelText(copy.label).props.placeholder).toBe(copy.placeholder);
  expect(screen.getByTestId('shop-send').props.accessibilityState).toEqual(
    expect.objectContaining({ disabled: true }),
  );
  expect(calls).toHaveLength(0);

  await fireEvent.press(screen.getByRole('button', { name: 'A raincoat' }));
  expect(await screen.findByText('Flare jeans')).toBeTruthy();
  expect(screen.getByTestId('shop-field').props.value).toBe('A raincoat');
  expect(calls[0]?.url).toContain('/shop/search?q=A+raincoat');
  // Searched: the starters give way to the results; no count, and no line over them.
  expect(screen.queryByText(copy.startWith)).toBeNull();
  expect(screen.queryByText(copy.note)).toBeNull();
  expect(screen.queryByText(wardrobe.header.count(1))).toBeNull();
  // The tile: the brand, the name and the price.
  expect(screen.getByText('COS')).toBeTruthy();
  expect(screen.getByText('€89')).toBeTruthy();

  // The send rests on words already sent, wakes when she edits them and rests again on them.
  const send = () => screen.getByTestId('shop-send').props.accessibilityState;
  expect(send()).toEqual(expect.objectContaining({ disabled: true, busy: false }));
  const sent = calls.length;
  await fireEvent.press(screen.getByTestId('shop-send'));
  expect(calls).toHaveLength(sent);
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'A raincoat in red');
  expect(send()).toEqual(expect.objectContaining({ disabled: false }));
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'A raincoat');
  expect(send()).toEqual(expect.objectContaining({ disabled: true }));

  // The × empties the box and the results, and the starters come back.
  await fireEvent.press(screen.getByRole('button', { name: copy.clear }));
  await waitFor(() => expect(screen.queryByText('Flare jeans')).toBeNull());
  expect(screen.getByTestId('shop-field').props.value).toBe('');
  expect(screen.queryByTestId('shop-clear')).toBeNull();
  expect(screen.getByText(copy.startWith)).toBeTruthy();
});

test('a link pasted in the Shop goes to link import, filed to her wishlist, not the search', async () => {
  const calls = mockFetch({ 'GET /shop/search': { items: [jeans] } });
  await renderWithApi(<ShopView />);
  const pasted = 'https://www.zara.com/ie/en/wide-leg-trousers-p1.html?v1=1&utm_source=google';
  await fireEvent.changeText(screen.getByTestId('shop-field'), pasted);
  // The box takes the whole link, past the search's own length.
  expect(screen.getByTestId('shop-field').props.value).toBe(pasted);
  await fireEvent.press(screen.getByTestId('shop-send'));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/wardrobe/link',
    params: { to: 'wishlist', url: pasted, from: 'shop' },
  });
  expect(calls.some((c) => c.url.includes('/shop/search'))).toBe(false);
  expect(screen.getByTestId('shop-field').props.value).toBe('');
});

test('she searches the Shop; the heart saves the piece, then removes it', async () => {
  const calls = mockFetch({
    'GET /shop/search': { items: [jeans] },
    'POST /shop/wishes': wish,
    [`DELETE /wishlist/items/${WISH_ID}`]: { ok: true },
    'GET /wishlist/items': { items: [wish], nextCursor: null },
  });
  // The save answers only when the test lets it, so a second tap lands while it is on its way.
  const answered = globalThis.fetch;
  let letSave: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    letSave = resolve;
  });
  globalThis.fetch = (async (input: unknown, init: RequestInit = {}) => {
    if (init.method === 'POST') await held;
    return answered(input as RequestInfo, init);
  }) as typeof fetch;
  await renderWithApi(<ShopView />);

  // One character sends nothing.
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'w');
  await fireEvent.press(screen.getByTestId('shop-send'));
  expect(calls).toHaveLength(0);

  await fireEvent.changeText(screen.getByTestId('shop-field'), 'white flare jeans');
  await fireEvent.press(screen.getByRole('button', { name: copy.send }));
  expect(await screen.findByText('Flare jeans')).toBeTruthy();
  expect(calls[0]?.url).toContain('/shop/search?q=white+flare+jeans');

  const heart = () => screen.getByTestId(`shop-heart-${jeans.id}`);
  expect(heart().props.accessibilityLabel).toBe(copy.wish('Flare jeans'));
  await fireEvent.press(heart());
  // Full at once; a second tap while it is filed files nothing twice.
  await waitFor(() =>
    expect(heart().props.accessibilityState).toEqual(expect.objectContaining({ selected: true })),
  );
  expect(screen.queryByText(copy.wished)).toBeNull();
  await fireEvent.press(heart());
  expect(screen.queryByText(copy.unwished)).toBeNull();
  letSave();
  expect(await screen.findByText(copy.wished)).toBeTruthy();
  expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ productId: '4PwlxxG' });

  // Saved, the same heart lets the wish go.
  await waitFor(() => expect(heart().props.accessibilityLabel).toBe(copy.unwish('Flare jeans')));
  await fireEvent.press(heart());
  expect(await screen.findByText(copy.unwished)).toBeTruthy();
  expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
  expect(heart().props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
});

test('a save that fails empties the heart and says why', async () => {
  mockFetch({
    'GET /shop/search': { items: [jeans] },
    'POST /shop/wishes': () => errorReply(503, 'capacity'),
  });
  await renderWithApi(<ShopView />);
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'flare jeans');
  await fireEvent.press(screen.getByTestId('shop-send'));
  await fireEvent.press(await screen.findByTestId(`shop-heart-${jeans.id}`));
  await waitFor(() =>
    expect(screen.getByTestId(`shop-heart-${jeans.id}`).props.accessibilityState).toEqual(
      expect.objectContaining({ selected: false }),
    ),
  );
  expect(screen.queryByText(copy.wished)).toBeNull();
});

// The Wardrobe's tab, taken down and drawn again as another segment and back does.
function Tab() {
  const [on, setOn] = useState(true);
  return (
    <>
      <Pressable testID="leave-and-return" onPress={() => setOn((v) => !v)} />
      {on ? <ShopView /> : null}
    </>
  );
}

test('a tile opens the piece’s page, and her results are there when she comes back', async () => {
  mockFetch({ 'GET /shop/search': { items: [jeans] } });
  await renderWithApi(<Tab />);
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'flare jeans');
  await fireEvent.press(screen.getByTestId('shop-send'));
  await fireEvent.press(await screen.findByRole('button', { name: copy.view('Flare jeans') }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/shop-piece/[id]',
    params: { id: jeans.id },
  });
  // Her words and results stand, from memory.
  await fireEvent.press(screen.getByTestId('leave-and-return'));
  expect(screen.queryByTestId('shop-field')).toBeNull();
  await fireEvent.press(screen.getByTestId('leave-and-return'));
  expect(await screen.findByText('Flare jeans')).toBeTruthy();
  expect(screen.getByTestId('shop-field').props.value).toBe('flare jeans');
  expect(screen.queryByText(copy.startWith)).toBeNull();
});

test('a search that finds nothing says so in one line', async () => {
  mockFetch({ 'GET /shop/search': { items: [] } });
  await renderWithApi(<ShopView />);
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'sparkly skirt');
  await fireEvent.press(screen.getByTestId('shop-send'));
  expect(await screen.findByText(copy.nothing)).toBeTruthy();
});

// Find this piece, from a wish (PRD, 2 Dec): the words handed over fill the box and are not sent.
test('words handed to the Shop fill its box, ready to send, with nothing searched', async () => {
  const calls = mockFetch({});
  function Handing() {
    const [, hand] = useShopFill();
    // biome-ignore lint/correctness/useExhaustiveDependencies: handed once, as a wish's page does.
    useEffect(() => {
      hand('Black leather loafers shoes Toteme');
    }, []);
    return <ShopView />;
  }
  await renderWithApi(<Handing />);
  await waitFor(() =>
    expect(screen.getByTestId('shop-field').props.value).toBe('Black leather loafers shoes Toteme'),
  );
  expect(screen.getByTestId('shop-send').props.accessibilityState).toEqual(
    expect.objectContaining({ disabled: false }),
  );
  expect(calls.some((c) => c.path.endsWith('/shop/search'))).toBe(false);
});

// A Shop piece's page (Shop tab design, 2 Dec).
test('a Shop piece’s page: its eyebrow and price, and the footer’s link to the shop', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  mockFetch({ [`GET /shop/products/${jeans.id}`]: jeans });
  await renderWithApi(<ShopPiece id={jeans.id} />);
  expect(await screen.findByRole('header', { name: 'Flare jeans' })).toBeTruthy();
  expect(screen.getByText(/Bottoms ·/)).toBeTruthy();
  expect(screen.getByText('COS')).toBeTruthy();
  expect(screen.getByText('€89')).toBeTruthy();
  // That Robes may earn is said here, by the link out, and nowhere on the results.
  expect(screen.getByText(copy.note)).toBeTruthy();
  const foot = within(screen.getByTestId('piece-footer'));
  expect(foot.getByTestId('shop-piece-save')).toBeTruthy();
  await fireEvent.press(foot.getByRole('button', { name: copy.shopAt('cos.com') }));
  expect(open).toHaveBeenCalledWith(jeans.url);
});

// Styled only once it is on her wishlist (Annie, 2 Dec): the footer's disc is the heart, no sparkle.
test('the footer’s heart saves it and opens the wish’s page; the page has no sparkle', async () => {
  mockFetch({
    [`GET /shop/products/${jeans.id}`]: jeans,
    'POST /shop/wishes': wish,
    'GET /wishlist/items': { items: [wish], nextCursor: null },
  });
  await renderWithApi(<ShopPiece id={jeans.id} />);
  expect(await screen.findByTestId('shop-piece-save')).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.piece.stylePiece })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: copy.wish('Flare jeans') }));
  expect(await screen.findByText(copy.wished)).toBeTruthy();
  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/wish/[id]',
      params: { id: WISH_ID },
    }),
  );
});

test('a piece no longer in the Shop says so, with the way back', async () => {
  mockFetch({ [`GET /shop/products/${jeans.id}`]: () => errorReply(404, 'not_found') });
  await renderWithApi(<ShopPiece id={jeans.id} />);
  expect(await screen.findByText(copy.gone)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('piece-back'));
  expect(mockRouter.back).toHaveBeenCalled();
});
