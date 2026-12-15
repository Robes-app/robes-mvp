import { wardrobe } from '@robes/copy';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { shopWishesKey } from '../src/features/shop/shop-wishes';
import { WishDetail } from '../src/features/wardrobe/WishDetail';
import { WishlistView } from '../src/features/wardrobe/WishlistView';
import { mockFetch, renderWithApi } from './support/api';
import { PIECE_ID, piece } from './support/fixtures';
import { mockRouter } from './support/router';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));

const WISH_ID = '99999999-9999-4999-8999-999999999999';
const wish = {
  id: WISH_ID,
  label: 'Black leather loafers',
  category: 'Shoes',
  categoryL2: null,
  categoryL3: null,
  color: null,
  brand: 'Toteme',
  note: null,
  price: null,
  currency: null,
  size: null,
  sourceUrl: null,
  sourceLabel: null,
  image: null,
  createdAt: '2026-09-24T10:00:00.000Z',
  updatedAt: '2026-09-24T10:00:00.000Z',
};

test('an empty wishlist opens the Add pieces sheet on the wishlist', async () => {
  mockFetch({
    'GET /wishlist/items': { items: [], nextCursor: null },
    'GET /inbox': { items: [], count: 0, counts: { inbox: 0, added: 0, discarded: 0 } },
  });
  await renderWithApi(<WishlistView />);
  expect(await screen.findByText(wardrobe.wishlistEmpty.title)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: `+ ${wardrobe.empty.action}` }));
  expect(await screen.findByTestId('add-pieces-sheet')).toBeTruthy();
  // Titled by where it files; a receipt is for pieces she bought, so From receipt is inactive.
  expect(screen.getByRole('header', { name: wardrobe.addSheet.titleTo.wishlist })).toBeTruthy();
  expect(
    screen.getByRole('button', { name: wardrobe.addSheet.fromReceipt }).props.accessibilityState,
  ).toEqual(expect.objectContaining({ disabled: true }));
  // The sheet is the three tiles and nothing under them (3b); a link carries the wishlist.
  expect(screen.queryByText(wardrobe.addSheet.manual)).toBeNull();
  await fireEvent.press(screen.getByTestId('add-sheet-link'));
  await fireEvent.changeText(screen.getByTestId('add-sheet-url'), 'https://shop.test/loafers');
  await fireEvent.press(screen.getByTestId('add-sheet-read'));
  await waitFor(() =>
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/wardrobe/link',
      params: { to: 'wishlist', url: 'https://shop.test/loafers' },
    }),
  );
});

// The shared piece row (canvas 3b): brand under the name, the price and the rose heart at the
// right; Bought lives on the wish's page (Annie, 9 Nov).
test('a wish’s row: its brand, its price and the heart that lets it go', async () => {
  const calls = mockFetch({
    'GET /wishlist/items': { items: [{ ...wish, price: 390, currency: 'EUR' }], nextCursor: null },
    [`DELETE /wishlist/items/${WISH_ID}`]: { ok: true },
  });
  await renderWithApi(<WishlistView />);
  expect(await screen.findByText('Toteme')).toBeTruthy();
  expect(screen.getByLabelText('€390')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: wardrobe.wishlist.unwish('Black leather loafers') }),
  );
  expect(await screen.findByText(wardrobe.wishlist.removed)).toBeTruthy();
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
});

test('removing a wish hides it at once and Undo restores it', async () => {
  const calls = mockFetch({
    'GET /wishlist/items': { items: [wish], nextCursor: null },
    [`DELETE /wishlist/items/${WISH_ID}`]: { ok: true },
    [`POST /wishlist/items/${WISH_ID}/restore`]: wish,
  });
  await renderWithApi(<WishlistView />);
  await fireEvent.press(
    await screen.findByRole('button', { name: wardrobe.wishlist.remove('Black leather loafers') }),
  );
  expect(await screen.findByText(wardrobe.wishlist.removed)).toBeTruthy();
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  await act(async () => {
    await fireEvent.press(screen.getByRole('button', { name: wardrobe.undo }));
  });
  await waitFor(() => expect(calls.some((c) => c.path.endsWith('/restore'))).toBe(true));
});

test('a wish reads as the rack card: Category · Brand, its price and "Not yours yet"', async () => {
  mockFetch({
    'GET /wishlist/items': {
      items: [
        wish,
        {
          ...wish,
          id: '12121212-1212-4212-8212-121212121212',
          label: 'Silk scarf',
          category: 'Accessories',
          brand: null,
          price: 27.95,
          currency: 'EUR',
        },
      ],
      nextCursor: null,
    },
  });
  await renderWithApi(<WishlistView />);
  // The search row under the glass (Robes MVP 3b) stands where the count line was.
  expect(await screen.findByLabelText(wardrobe.search.wishlist)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: wardrobe.header.grid }));
  // The tile reads the price alone (PRD rev 3 §7.2); "Not yours yet" where there is none.
  expect(await screen.findByText('€27.95')).toBeTruthy();
  expect(screen.getByText('Not yours yet')).toBeTruthy();
  // The full heart beside the text lets a wish go (Piece card design, 2 Dec).
  expect(
    screen.getByRole('button', { name: wardrobe.wishlist.unwish('Black leather loafers') }),
  ).toBeTruthy();
  // The category chips carry their counts and narrow the grid.
  await fireEvent.press(screen.getByRole('button', { name: 'Shoes 1' }));
  await waitFor(() => expect(screen.queryByText('Silk scarf')).toBeNull());
  await fireEvent.press(screen.getByRole('button', { name: 'Shoes 1' }));
  // Her search finds a wish by name, brand or shop.
  await fireEvent.changeText(screen.getByLabelText(wardrobe.search.wishlist), 'scarf');
  expect(await screen.findByText('Silk scarf')).toBeTruthy();
  expect(screen.queryByText('Black leather loafers')).toBeNull();
});

// A wish's page (canvas 3b, PRD rev 3 §7.3; piece pages design, 2 Dec): the piece's anatomy with
// Brand and Shop, WEARING with its rows waiting for their data. The footer's button is the way to
// the shop, beside the sparkle; Save to wardrobe is the outline at the end of the page (PRD, 2 Dec).
// No Delete piece and no "I bought this"; what Robes may earn stands beside the shop link.
test('a wish opens its page: Shop at the retailer in the footer, a note saves, Save to wardrobe promotes at once', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const calls = mockFetch({
    [`GET /wishlist/items/${WISH_ID}`]: {
      ...wish,
      sourceUrl: 'https://toteme.com/loafers',
      sourceLabel: 'toteme.com',
    },
    [`PATCH /wishlist/items/${WISH_ID}`]: { ...wish, note: 'For the wedding' },
    [`POST /wishlist/items/${WISH_ID}/promote`]: piece({ label: wish.label }),
    'GET /wishlist/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<WishDetail id={WISH_ID} />);
  expect(await screen.findByRole('header', { name: wish.label })).toBeTruthy();
  expect(screen.getByRole('button', { name: `${wardrobe.piece.brand}: Toteme` })).toBeTruthy();
  expect(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.shop}: toteme.com` }),
  ).toBeTruthy();
  expect(screen.queryByTestId('delete-piece')).toBeNull();
  expect(screen.queryByText('I bought this')).toBeNull();
  expect(screen.getByTestId('wish-shop-note')).toHaveTextContent(wardrobe.shop.note);
  // The bar's heart is full; the footer holds the one button and the sparkle.
  expect(screen.getByTestId('wish-heart').props.accessibilityState).toEqual(
    expect.objectContaining({ selected: true }),
  );
  const foot = within(screen.getByTestId('piece-footer'));
  expect(foot.queryByRole('button', { name: wardrobe.wishlist.toWardrobe })).toBeNull();
  expect(foot.getByRole('button', { name: wardrobe.piece.stylePiece })).toBeTruthy();
  await fireEvent.press(foot.getByRole('button', { name: wardrobe.shop.shopAt('toteme.com') }));
  expect(open).toHaveBeenCalledWith('https://toteme.com/loafers');
  await fireEvent.press(
    screen.getByRole('button', { name: `${wardrobe.piece.rows.notes}: ${wardrobe.piece.add}` }),
  );
  await fireEvent.changeText(screen.getByLabelText(wardrobe.piece.rows.notes), 'For the wedding');
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.saveField }));
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ note: 'For the wedding' });
  await fireEvent.press(screen.getByTestId('wish-to-wardrobe'));
  // Nothing is asked: it is promoted at the tap, and said.
  expect(await screen.findByText(wardrobe.wishlist.toWardrobeToast)).toBeTruthy();
  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/piece/[id]',
      params: { id: PIECE_ID },
    }),
  );
});

// Saved from the Shop this session, then saved to her wardrobe: the Shop forgets the wish, so the
// same piece there never opens a wish that is gone (Annie, 3 Dec: "Robes couldn't find that").
test('Save to wardrobe makes the Shop forget the wish', async () => {
  mockFetch({
    [`GET /wishlist/items/${WISH_ID}`]: wish,
    [`POST /wishlist/items/${WISH_ID}/promote`]: piece({ label: wish.label }),
    'GET /wishlist/items': { items: [], nextCursor: null },
  });
  const { queryClient } = await renderWithApi(<WishDetail id={WISH_ID} />);
  queryClient.setQueryData(shopWishesKey, { 'prod-heels': wish, 'prod-other': null });
  await fireEvent.press(await screen.findByTestId('wish-to-wardrobe'));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
  expect(queryClient.getQueryData(shopWishesKey)).toEqual({ 'prod-other': null });
});

test('a wish’s WEARING tab: New, and its rows drawn but waiting for their data', async () => {
  mockFetch({ [`GET /wishlist/items/${WISH_ID}`]: wish });
  await renderWithApi(<WishDetail id={WISH_ID} />);
  await fireEvent.press(await screen.findByRole('tab', { name: wardrobe.piece.tabs.wearing }));
  expect(screen.getByText(wardrobe.piece.rows.worn)).toBeTruthy();
  expect(screen.getByText(wardrobe.card.new)).toBeTruthy();
  expect(screen.getByText(wardrobe.piece.rows.inLooks)).toBeTruthy();
  // Seasons and Wear it for are facts here, not doors, until a wish can hold them.
  expect(
    screen.queryByRole('button', { name: new RegExp(`^${wardrobe.piece.rows.season}`) }),
  ).toBeNull();
  expect(
    screen.queryByRole('button', { name: new RegExp(`^${wardrobe.piece.rows.wearFor}`) }),
  ).toBeNull();
});

test('the heart in a wish’s bar lets it go behind Undo, and goes back', async () => {
  const calls = mockFetch({
    [`GET /wishlist/items/${WISH_ID}`]: wish,
    [`DELETE /wishlist/items/${WISH_ID}`]: { ok: true },
    'GET /wishlist/items': { items: [], nextCursor: null },
  });
  await renderWithApi(<WishDetail id={WISH_ID} />);
  await fireEvent.press(
    await screen.findByRole('button', { name: wardrobe.wishlist.unwish(wish.label) }),
  );
  await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(await screen.findByText(wardrobe.wishlist.removed)).toBeTruthy();
  expect(screen.getByRole('button', { name: wardrobe.undo })).toBeTruthy();
});

// "When there's no retailer" (PRD, 2 Dec): the footer's button never dead-ends.
test('a wish with no shop link finds the piece: the Shop opens with its box filled, not sent', async () => {
  const calls = mockFetch({
    [`GET /wishlist/items/${WISH_ID}`]: wish,
    'GET /me/features': { trips: false, shop: true },
  });
  await renderWithApi(<WishDetail id={WISH_ID} />);
  const foot = within(await screen.findByTestId('piece-footer'));
  await fireEvent.press(await foot.findByRole('button', { name: wardrobe.wishlist.find }));
  expect(mockRouter.push).toHaveBeenCalledWith('/wardrobe?segment=shop');
  expect(calls.some((c) => c.path.endsWith('/shop/search'))).toBe(false);
  // Save to wardrobe stands at the end of the page.
  expect(screen.getByRole('button', { name: wardrobe.wishlist.toWardrobe })).toBeTruthy();
});

test('with the Shop shut, a wish with no link keeps Save to wardrobe as its one button', async () => {
  mockFetch({ [`GET /wishlist/items/${WISH_ID}`]: wish });
  await renderWithApi(<WishDetail id={WISH_ID} />);
  const foot = within(await screen.findByTestId('piece-footer'));
  expect(foot.getByRole('button', { name: wardrobe.wishlist.toWardrobe })).toBeTruthy();
  expect(screen.queryByRole('button', { name: wardrobe.wishlist.find })).toBeNull();
});

// A piece is styled from its wish's page (Annie, 2 Dec): the page opens at rest, and its sparkle
// puts the box up with the wish as its chip.
test('a wish opens at rest; its sparkle puts the style box up, the wish as its chip', async () => {
  mockFetch({
    [`GET /wishlist/items/${WISH_ID}`]: wish,
    'GET /wardrobe/summary': { total: 4, categories: [] },
  });
  await renderWithApi(<WishDetail id={WISH_ID} />);
  const sparkle = await screen.findByRole('button', { name: wardrobe.piece.stylePiece });
  expect(screen.queryByTestId('piece-chip')).toBeNull();
  await fireEvent.press(sparkle);
  expect(await screen.findByTestId('piece-chip')).toBeTruthy();
});
