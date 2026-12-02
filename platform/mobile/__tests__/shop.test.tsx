import { wardrobe } from '@robes/copy';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { ShopView } from '../src/features/shop/ShopView';
import { mockFetch, renderWithApi } from './support/api';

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

// Look prompt PRD H2–H6: the prompt alone before a search; then the count, how the results are
// ordered, and each piece with its price and shop; the heart files it and says so.
test('she searches the Shop and hearts a piece', async () => {
  const calls = mockFetch({
    'GET /shop/search': { items: [jeans] },
    'POST /shop/wishes': wish,
    'GET /wishlist/items': { items: [wish], nextCursor: null },
  });
  await renderWithApi(<ShopView />);
  expect(screen.queryByText(copy.note)).toBeNull();
  expect(calls).toHaveLength(0);

  // One character sends nothing.
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'w');
  await fireEvent.press(screen.getByTestId('shop-send'));
  expect(calls).toHaveLength(0);

  await fireEvent.changeText(screen.getByTestId('shop-field'), 'white flare jeans');
  await fireEvent.press(screen.getByRole('button', { name: copy.search }));
  expect(await screen.findByText('Flare jeans')).toBeTruthy();
  expect(screen.getByText(copy.note)).toBeTruthy();
  expect(screen.getByText('€89 · cos.com')).toBeTruthy();
  expect(calls[0]?.url).toContain('/shop/search?q=white+flare+jeans');

  await fireEvent.press(screen.getByRole('button', { name: copy.wish('Flare jeans') }));
  expect(await screen.findByText(copy.wished('Flare jeans'))).toBeTruthy();
  const post = calls.find((c) => c.method === 'POST');
  expect(post?.body).toEqual({ productId: '4PwlxxG' });

  // The send is now the ×: it clears her words and the results.
  await fireEvent.press(screen.getByRole('button', { name: copy.clear }));
  await waitFor(() => expect(screen.queryByText('Flare jeans')).toBeNull());
});

test('a search that finds nothing says so in one line', async () => {
  mockFetch({ 'GET /shop/search': { items: [] } });
  await renderWithApi(<ShopView />);
  await fireEvent.changeText(screen.getByTestId('shop-field'), 'sparkly skirt');
  await fireEvent.press(screen.getByTestId('shop-send'));
  expect(await screen.findByText(copy.nothing)).toBeTruthy();
});
