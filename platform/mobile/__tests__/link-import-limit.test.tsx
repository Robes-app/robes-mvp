import { wardrobe } from '@robes/copy';
import { screen } from '@testing-library/react-native';
import { LinkImport } from '../src/features/wardrobe/LinkImport';
import { mockFetch, renderWithApi } from './support/api';
import { AGREED, JOB_ID } from './support/fixtures';
import { mockParams } from './support/router';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));
// The limit is 20 s in the app; a short one here keeps the test on real timers.
jest.mock('@robes/core/jobs', () => ({
  ...jest.requireActual('@robes/core/jobs'),
  LINK_IMPORT_LIMIT_MS: 300,
}));

const link = wardrobe.add.link;

test('a read with no answer stops spinning after the time limit and offers a screenshot', async () => {
  mockFetch({
    'POST /imports/link': { jobId: JOB_ID, status: 'queued' },
    [`GET /jobs/${JOB_ID}`]: {
      id: JOB_ID,
      kind: 'link_import',
      status: 'running',
      stage: 'text',
      output: {},
      error: null,
      cancelRequested: false,
      createdAt: '2026-09-24T10:00:00.000Z',
    },
    'GET /me/consents': AGREED,
  });
  mockParams.to = 'wishlist';
  mockParams.url = 'https://www.dior.com/en_ie/bag';
  await renderWithApi(<LinkImport />);
  expect(screen.queryByRole('button', { name: link.addScreenshot })).toBeNull();
  expect(await screen.findByRole('button', { name: link.addScreenshot })).toBeTruthy();
  expect(screen.getByText(link.failed)).toBeTruthy();
  expect(screen.queryByRole('button', { name: link.fixIt })).toBeNull();
  expect(screen.queryByRole('button', { name: link.read })).toBeNull();
});
