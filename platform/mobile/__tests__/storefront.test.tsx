import { waitFor } from '@testing-library/react-native';
import { readStorefront, StorefrontSync } from '../src/lib/storefront';
import { ME, mockFetch, renderWithApi } from './support/api';

const mockSession = { data: { user: { id: ME.id } } as unknown };
jest.mock('../src/lib/auth-client', () => ({
  authClient: { getCookie: () => null, useSession: () => mockSession },
}));

const { api } = require('../src/lib/api') as typeof import('../src/lib/api');

beforeEach(() => {
  mockSession.data = { user: { id: ME.id } };
});

const updates = (calls: ReturnType<typeof mockFetch>) => calls.filter((c) => c.method === 'PATCH');

test('reads only the stores Robes opens in, and never throws', async () => {
  await expect(readStorefront(async () => 'USA')).resolves.toBe('USA');
  await expect(readStorefront(async () => 'CRI')).resolves.toBeNull();
  await expect(readStorefront(async () => null)).resolves.toBeNull();
  await expect(
    readStorefront(async () => {
      throw new Error('no store');
    }),
  ).resolves.toBeNull();
  // No native module (Expo Go, Android, the tests): her timezone stands in.
  await expect(readStorefront(null)).resolves.toBeNull();
});

test('sends her App Store country once she is signed in', async () => {
  const calls = mockFetch({
    'GET /me': ME,
    'PATCH /me': () => ({ ...ME, country: 'US', currency: 'USD' }),
  });
  await renderWithApi(<StorefrontSync client={api} read={async () => 'USA'} />);
  await waitFor(() => expect(updates(calls)).toHaveLength(1));
  expect(updates(calls)[0]?.body).toEqual({ storefront: 'USA' });
});

test('sends nothing without a store or signed out', async () => {
  const calls = mockFetch({ 'GET /me': ME });
  await renderWithApi(<StorefrontSync client={api} read={async () => null} />);
  mockSession.data = null;
  await renderWithApi(<StorefrontSync client={api} read={async () => 'GBR'} />);
  await new Promise((r) => setTimeout(r, 50));
  expect(updates(calls)).toHaveLength(0);
});
