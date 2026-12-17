import { consent, twin, ui, you } from '@robes/copy';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';
import { DeleteAccount } from '../src/features/you/DeleteAccount';
import { Notifications } from '../src/features/you/Notifications';
import { Privacy } from '../src/features/you/Privacy';
import { YouMenu } from '../src/features/you/YouMenu';
import { ME, mockFetch, renderWithApi } from './support/api';
import { styleDna } from './support/fixtures';
import { mockRouter } from './support/router';

const mockSignOut = jest.fn(async () => ({}));
jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({})) }));
jest.mock('../src/lib/auth-client', () => ({
  authClient: { getCookie: () => null, signOut: () => mockSignOut() },
}));

beforeEach(() => jest.clearAllMocks());

const ITEMS = [
  {
    key: 'receipts:2',
    kind: 'receipts',
    text: '2 receipts to review',
    line: null,
    date: null,
    lookId: null,
  },
  {
    key: 'diary:2026-09-30',
    kind: 'diary',
    text: 'Log Wednesday’s wear',
    line: null,
    date: '2026-09-30',
    lookId: null,
  },
];
// The row counts the cards she has not seen (design "Onboarding notifications", 19 Nov).
const WAITING = { items: ITEMS, cards: ITEMS.map((i) => ({ ...i, seen: false, section: null })) };

test('Settings (Felix SettingsView): Tabs over one drill card each; Account keeps every row', async () => {
  mockFetch({ 'GET /me': ME, 'GET /me/dna': styleDna(), 'GET /me/notifications': WAITING });
  const { queryClient } = await renderWithApi(<YouMenu />);
  // The pill toggle is gone: Style profile · Account are underline tabs.
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.getByRole('tab', { name: twin.tabs.style }).props.accessibilityState.selected).toBe(
    true,
  );
  // Style profile: three drill rows.
  for (const label of [twin.cards.twin, twin.cards.dna, twin.cards.observations]) {
    expect(await screen.findByRole('button', { name: label })).toBeTruthy();
  }
  await fireEvent.press(screen.getByRole('button', { name: twin.cards.observations }));
  expect(mockRouter.push).toHaveBeenCalledWith('/you/observations');

  await fireEvent.press(screen.getByRole('tab', { name: twin.tabs.account }));
  // Details prints her name and leads to the page it always did.
  await fireEvent.press(
    await screen.findByRole('button', { name: `${you.rows.details} · ${ME.firstName}` }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith('/you/account');
  // Her email reads in place: a row, not a door.
  expect(screen.getByText(ME.email)).toBeTruthy();
  expect(screen.queryByRole('button', { name: new RegExp(you.account.email) })).toBeNull();
  // Notifications shows what waits behind the bell, never as a fraction.
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${you.rows.notifications} · ${you.rows.newAlerts(2)}`,
    }),
  );
  expect(mockRouter.push).toHaveBeenCalledWith('/you/notifications');
  // Every row the tab had stays, behind the same routes.
  for (const [label, route] of [
    [you.rows.receipts, '/you/receipts'],
    [you.rows.privacy, '/you/privacy'],
    [you.deletion.title, '/you/delete'],
  ] as const) {
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(mockRouter.push).toHaveBeenCalledWith(route);
  }
  for (const label of [you.legal.privacyNotice, you.legal.terms]) {
    expect(screen.getByRole('link', { name: label })).toBeTruthy();
  }
  // Help opens the support page's in-app layout in an in-app browser, not a new email.
  await fireEvent.press(screen.getByRole('link', { name: you.rows.help }));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
    'https://www.byrobes.com/support?from=app',
  );
  // Each row is Felix's 48pt drill row on one card.
  const rows = screen.getByTestId('account-rows');
  expect(rows.props.className).toContain('rounded-soft');
  expect(screen.getByRole('button', { name: you.rows.receipts }).props.style).toMatchObject({
    height: 48,
  });

  // Sign out is the outline button under the card: an action, so no chevron.
  await fireEvent.press(screen.getByRole('button', { name: you.signOut }));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/sign-in'));
  expect(mockSignOut).toHaveBeenCalled();
  expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
});

test('Country and Default location are their own rows, each saved from its drawer', async () => {
  const calls = mockFetch({
    'GET /me': { ...ME, country: 'IE' },
    'GET /me/dna': styleDna(),
    'GET /me/notifications': { items: [], cards: [] },
    'PATCH /me': (init: RequestInit) => ({ ...ME, ...JSON.parse(String(init.body)) }),
  });
  await renderWithApi(<YouMenu initialTab="account" />);
  await fireEvent.press(
    await screen.findByRole('button', {
      name: `${you.account.country} · ${you.account.countries.IE}`,
    }),
  );
  expect(screen.getByText(you.account.countryHint)).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: you.account.countries.US }));
  await waitFor(() =>
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ country: 'US' }),
  );

  await fireEvent.press(
    screen.getByRole('button', { name: `${you.account.homeCity} · ${twin.dnaPage.notYet}` }),
  );
  expect(screen.getByText(you.account.homeCityHint)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText(you.account.homeCity), 'Dublin');
  const [done] = screen.getAllByRole('button', { name: ui.done }).slice(-1);
  if (done) await fireEvent.press(done);
  await waitFor(() =>
    expect(calls.filter((c) => c.method === 'PATCH').at(-1)?.body).toEqual({ homeCity: 'Dublin' }),
  );
});

test('with nothing waiting, Notifications carries no value', async () => {
  const calls = mockFetch({
    'GET /me': ME,
    'GET /me/dna': styleDna(),
    'GET /me/notifications': { items: [], cards: [] },
  });
  const { queryClient } = await renderWithApi(<YouMenu initialTab="account" />);
  await waitFor(() => expect(calls.some((c) => c.path.endsWith('/me/notifications'))).toBe(true));
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  expect(screen.getByRole('button', { name: you.rows.notifications })).toBeTruthy();
  expect(screen.queryByText(/ new$/)).toBeNull();
});

// Nothing sends a morning cue yet (Annie, 16 Dec), so she is never offered one.
test('Notifications offers only what Robes sends', async () => {
  mockFetch({ 'GET /me': ME });
  await renderWithApi(<Notifications />);
  expect(await screen.findByLabelText(you.notifications.looksReady)).toBeTruthy();
  expect(screen.getByLabelText(you.notifications.nudges)).toBeTruthy();
  expect(screen.getByLabelText(you.notifications.receipts)).toBeTruthy();
  expect(screen.queryByLabelText(you.notifications.morningCue)).toBeNull();
});

test('a notification toggle flips at once and saves just that key', async () => {
  const calls = mockFetch({
    'GET /me': ME,
    'PATCH /me': { ...ME, notifications: { ...ME.notifications, nudges: true } },
  });
  await renderWithApi(<Notifications />);
  const nudges = await screen.findByLabelText(you.notifications.nudges);
  // The row is the switch (36×22, not the system one): a tap flips it.
  expect(nudges.props.accessibilityState.checked).toBe(false);
  await fireEvent.press(nudges);
  await waitFor(() =>
    expect(screen.getByLabelText(you.notifications.nudges).props.accessibilityState.checked).toBe(
      true,
    ),
  );
  await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    notifications: { nudges: true },
  });
});

// Audit F8: the phone's own permission leads the page. Off, a row sends her to Settings; never
// asked, a row asks; allowed, nothing stands above the switches.
const pushMock = () => jest.requireMock('expo-notifications') as { getPermissionsAsync: jest.Mock };

test.each([
  ['denied', 'push-system-off'],
  ['undetermined', 'push-system-ask'],
  ['granted', null],
] as const)('Notifications with the phone’s permission %s', async (status, row) => {
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  pushMock().getPermissionsAsync.mockResolvedValue({ status });
  try {
    mockFetch({ 'GET /me': ME });
    await renderWithApi(<Notifications />);
    expect(await screen.findByLabelText(you.notifications.nudges)).toBeTruthy();
    if (row) {
      await fireEvent.press(await screen.findByTestId(row));
      if (status === 'denied') expect(openSettings).toHaveBeenCalled();
    } else {
      await waitFor(() => expect(pushMock().getPermissionsAsync).toHaveBeenCalled());
      expect(screen.queryByTestId('push-system-off')).toBeNull();
      expect(screen.queryByTestId('push-system-ask')).toBeNull();
    }
  } finally {
    pushMock().getPermissionsAsync.mockResolvedValue({ status: 'undetermined' });
    openSettings.mockRestore();
  }
});

test('turning usage counts off also withdraws recordings', async () => {
  const calls = mockFetch({
    'GET /me/consents': {
      analytics: true,
      replay: true,
      marketing_email: null,
      photo_analysis: null,
      look_sharing: null,
      recordings: true,
      ai_processing: null,
    },
    'POST /me/consents': {
      analytics: false,
      replay: false,
      marketing_email: null,
      photo_analysis: null,
      look_sharing: null,
      recordings: false,
      ai_processing: null,
    },
  });
  await renderWithApi(<Privacy />);
  await fireEvent.press(await screen.findByLabelText(consent.analyticsLabel));
  // The page also asks for her data export; the consent write is the one POST.
  await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    source: 'ios',
    consents: { analytics: false, recordings: false },
  });
});

test('Screen recordings asks afresh: a yes to masked recordings leaves the switch off', async () => {
  const before = {
    analytics: true,
    replay: true,
    marketing_email: null,
    photo_analysis: null,
    look_sharing: null,
    recordings: null,
    ai_processing: null,
  };
  const calls = mockFetch({
    'GET /me/consents': before,
    'POST /me/consents': { ...before, recordings: true },
  });
  await renderWithApi(<Privacy />);
  const recordings = await screen.findByLabelText(consent.replayLabel);
  expect(recordings.props.accessibilityState?.checked ?? recordings.props.value).toBeFalsy();
  await fireEvent.press(recordings);
  await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    source: 'ios',
    consents: { recordings: true },
  });
});

test('sharing her looks is its own yes, with no usage counts needed', async () => {
  const unanswered = {
    analytics: false,
    replay: false,
    marketing_email: null,
    photo_analysis: null,
    look_sharing: null,
    recordings: null,
    ai_processing: null,
  };
  const calls = mockFetch({
    'GET /me/consents': unanswered,
    'POST /me/consents': { ...unanswered, look_sharing: true },
  });
  await renderWithApi(<Privacy />);
  await fireEvent.press(await screen.findByLabelText(consent.sharingLabel));
  await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
    source: 'ios',
    consents: { look_sharing: true },
  });
});

test('Download your data: prepare, then the ready file opens to download (SEC-81)', async () => {
  const exp = (over: object) => ({
    id: '99999999-9999-4999-8999-999999999999',
    status: 'requested',
    requestedAt: '2026-10-28T10:00:00.000Z',
    readyAt: null,
    expiresAt: null,
    downloadUrl: null,
    ...over,
  });
  let ready = false;
  const calls = mockFetch({
    'GET /me/consents': {
      analytics: false,
      replay: false,
      marketing_email: null,
      photo_analysis: null,
      look_sharing: null,
      recordings: null,
      ai_processing: null,
    },
    'GET /me/exports': () => ({
      export: ready ? exp({ status: 'ready', downloadUrl: 'https://files.test/robes.zip' }) : null,
    }),
    'POST /me/exports': exp({}),
  });
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const { queryClient } = await renderWithApi(<Privacy />);
  await fireEvent.press(await screen.findByRole('button', { name: you.dataExport.request }));
  expect(await screen.findByText(you.dataExport.preparing)).toBeTruthy();
  expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/me/exports'))).toBe(true);
  ready = true;
  await queryClient.invalidateQueries();
  await fireEvent.press(await screen.findByRole('button', { name: you.dataExport.download }));
  expect(open).toHaveBeenCalledWith('https://files.test/robes.zip');
});

test('deleting the account needs DELETE typed, then signs out', async () => {
  const calls = mockFetch({
    'GET /me/deletion': { request: null },
    'POST /me/deletion': { status: 'requested', requestedAt: '2026-09-24T10:00:00.000Z' },
  });
  await renderWithApi(<DeleteAccount />);
  const confirm = await screen.findByRole('button', { name: you.deletion.confirm });
  expect(confirm.props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText(you.deletion.confirmLabel), 'DELETE');
  await fireEvent.press(screen.getByRole('button', { name: you.deletion.confirm }));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
  expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ confirm: 'DELETE' });
});

test('the Robes noticed card keeps the first waiting line', async () => {
  const id = '88888888-8888-4888-8888-888888888888';
  const line = {
    id,
    list: 'rules',
    text: 'No double denim',
    because: 'You said it on “Saturday”',
    origin: 'prompt',
  };
  const calls = mockFetch({
    'GET /me': ME,
    'GET /me/dna': styleDna({ observations: [line as never] }),
    [`POST /me/dna/observations/${id}/keep`]: styleDna(),
  });
  await renderWithApi(<YouMenu />);
  expect(await screen.findByText('No double denim.')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', {
      name: twin.observations.answer(twin.observations.keep, 'No double denim'),
    }),
  );
  await waitFor(() =>
    expect(calls.some((c) => c.method === 'POST' && c.path.endsWith('/keep'))).toBe(true),
  );
  expect(await screen.findByText(twin.noticed.kept)).toBeTruthy();
});

// Launch audit, 4 Dec: with no signal Sign out did nothing at all.
test('with no connection, Sign out still clears her data and goes to sign-in', async () => {
  mockSignOut.mockRejectedValueOnce(new TypeError('Network request failed'));
  mockFetch({
    'GET /me': ME,
    'GET /me/dna': styleDna(),
    'GET /me/notifications': { items: [], cards: [] },
  });
  const { queryClient } = await renderWithApi(<YouMenu initialTab="account" />);
  // A spy, not the cache's length: the mock router never unmounts this screen, so its queries
  // can fetch again after the clear and refill the cache (flaky on CI, 4 Dec).
  const clear = jest.spyOn(queryClient, 'clear');
  await fireEvent.press(await screen.findByRole('button', { name: you.signOut }));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/sign-in'));
  expect(clear).toHaveBeenCalled();
});
