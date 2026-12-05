import { errors, ui } from '@robes/copy';
import { fireEvent, screen } from '@testing-library/react-native';
import OnboardingLayout from '../src/app/onboarding/_layout';
import { APP_STORE_URL, TESTFLIGHT_URL, updateUrl } from '../src/lib/config';
import { errorReply, ME, mockFetch, renderWithApi } from './support/api';

jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    ...jest.requireActual('./support/router').mockRouterModule,
    Stack: () => <Text>Onboarding steps</Text>,
  };
});
jest.mock('../src/lib/auth-client', () => ({
  authClient: {
    getCookie: () => null,
    useSession: () => ({ isPending: false, data: { user: { id: 'u' } } }),
  },
}));

beforeEach(() => jest.clearAllMocks());

// Launch audit, 4 Dec: a signed-in launch whose /me failed turned a spinner for ever.
test('signed in, an unread /me says so and offers Try again, which reads it again', async () => {
  let fail = true;
  const calls = mockFetch({
    'GET /me': () => (fail ? errorReply(500, 'internal') : { ...ME, onboarded: false }),
  });
  await renderWithApi(<OnboardingLayout />);
  expect(await screen.findByText(errors.internal)).toBeOnTheScreen();
  expect(screen.queryByText('Onboarding steps')).toBeNull();

  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: ui.retry }));
  expect(await screen.findByText('Onboarding steps')).toBeOnTheScreen();
  expect(calls.filter((c) => c.path.endsWith('/me'))).toHaveLength(2);
});

test.each([
  ['a 1.0.0 production build opens the App Store', 'production', '1.0.0', APP_STORE_URL],
  ['a later production build opens the App Store', 'production', '1.2.3', APP_STORE_URL],
  ['a 0.x production build opens TestFlight', 'production', '0.10.0', TESTFLIGHT_URL],
  ['a staging build opens TestFlight', 'staging', '1.0.0', TESTFLIGHT_URL],
  ['a dev build opens TestFlight', 'dev', '1.0.0', TESTFLIGHT_URL],
])('Update: %s', (_, env, version, url) => {
  expect(updateUrl(env, version)).toBe(url);
});
