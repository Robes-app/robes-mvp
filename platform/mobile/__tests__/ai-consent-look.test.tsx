import { consent, lookbook, ui, wardrobe } from '@robes/copy';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { DraftLook } from '../src/features/looks/DraftLook';
import { PieceStyle } from '../src/features/wardrobe/PieceStyle';
import { mockFetch, renderWithApi } from './support/api';
import { AGREED, JOB_ID, LOOK_ID, look, piece } from './support/fixtures';
import { openPrompt } from './support/prompt';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

// Onboarding skipped without the tick, then a look asked for: her words and her style go to Google
// Gemini, so nothing is sent before her yes (App Store 5.1.2(i); Annie, 16 Dec 2026).
const SKIPPED = {
  'GET /me/consents': { ...AGREED, ai_processing: null },
  'POST /me/consents': AGREED,
};
const asked = (calls: ReturnType<typeof mockFetch>, path: string) =>
  calls.filter((c) => c.method === 'POST' && c.path.endsWith(path));

async function agree() {
  expect(await screen.findByText(consent.aiAskLookTitle)).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: consent.aiAgreeLook }));
  await fireEvent.press(screen.getByTestId('ai-consent-agree'));
}

test('a new look in her words waits for her yes, then goes with the words she typed', async () => {
  const calls = mockFetch({
    ...SKIPPED,
    'POST /looks/prompt': { jobId: JOB_ID, status: 'queued' },
  });
  await renderWithApi(<DraftLook id="new" presentation="sheet" onClose={() => undefined} />);
  await fireEvent.changeText(await openPrompt(), 'relaxed weekend brunch');
  await fireEvent.press(screen.getByTestId('prompt-send'));
  expect(await screen.findByText(consent.aiAskLookTitle)).toBeTruthy();
  expect(asked(calls, '/looks/prompt')).toEqual([]);
  await agree();
  await waitFor(() => expect(asked(calls, '/looks/prompt')).toHaveLength(1));
  expect(asked(calls, '/looks/prompt')[0]?.body).toMatchObject({
    prompt: 'relaxed weekend brunch',
  });
  expect(asked(calls, '/me/consents')[0]?.body).toMatchObject({
    consents: { ai_processing: true },
  });
});

test('styling a piece waits for her yes too', async () => {
  const calls = mockFetch({
    ...SKIPPED,
    'POST /looks/prompt': { jobId: JOB_ID, status: 'queued' },
  });
  await renderWithApi(<PieceStyle piece={piece()} hidden={false} />);
  await fireEvent.press(screen.getByRole('button', { name: wardrobe.piece.stylePiece }));
  await fireEvent.press(screen.getByTestId('prompt-send'));
  expect(await screen.findByText(consent.aiAskLookTitle)).toBeTruthy();
  expect(asked(calls, '/looks/prompt')).toEqual([]);
  await agree();
  await waitFor(() => expect(asked(calls, '/looks/prompt')).toHaveLength(1));
});

test('changing a saved look waits for her yes too', async () => {
  const saved = look({ status: 'saved' });
  const calls = mockFetch({
    ...SKIPPED,
    [`GET /looks/${LOOK_ID}`]: saved,
    [`POST /looks/${LOOK_ID}/ask`]: { jobId: JOB_ID, status: 'queued' },
  });
  await renderWithApi(<DraftLook id={LOOK_ID} presentation="saved" onClose={() => undefined} />);
  await fireEvent.changeText(await openPrompt(), 'swap the coat');
  await fireEvent.press(screen.getByTestId('prompt-send'));
  expect(await screen.findByText(consent.aiAskLookTitle)).toBeTruthy();
  expect(asked(calls, '/ask')).toEqual([]);
  await agree();
  await waitFor(() => expect(asked(calls, '/ask')).toHaveLength(1));
});

// Built by hand, a look is drawn by Google Gemini too (Annie, 17 Dec 2026).
const draft = look({
  status: 'draft',
  setId: null,
  frame: false,
  model: null,
  onModel: null,
  image: null,
});
const HAND_BUILT = {
  ...SKIPPED,
  [`GET /looks/${LOOK_ID}`]: draft,
  [`POST /looks/${LOOK_ID}/render`]: { jobId: JOB_ID, status: 'queued' },
};

test('a hand-built draft is not drawn before her yes, then is', async () => {
  const calls = mockFetch(HAND_BUILT);
  await renderWithApi(<DraftLook id={LOOK_ID} presentation="sheet" onClose={() => undefined} />);
  expect(await screen.findByText(consent.aiAskLookTitle, {}, { timeout: 4000 })).toBeTruthy();
  expect(asked(calls, '/render')).toEqual([]);
  await agree();
  await waitFor(() => expect(asked(calls, '/render')).toHaveLength(1), { timeout: 4000 });
});

test('closed, the draft stands undrawn and Dress your model asks again', async () => {
  const calls = mockFetch(HAND_BUILT);
  await renderWithApi(<DraftLook id={LOOK_ID} presentation="sheet" onClose={() => undefined} />);
  expect(await screen.findByText(consent.aiAskLookTitle, {}, { timeout: 4000 })).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('button', { name: ui.close }).at(-1) as never);
  await waitFor(() => expect(screen.queryByText(consent.aiAskLookTitle)).toBeNull());
  await fireEvent.press(
    await screen.findByRole('button', { name: new RegExp(lookbook.draft.pillDress) }),
  );
  expect(await screen.findByText(consent.aiAskLookTitle)).toBeTruthy();
  expect(asked(calls, '/render')).toEqual([]);
});

test('opening a saved look with no picture asks nothing and draws nothing', async () => {
  const calls = mockFetch({
    ...HAND_BUILT,
    [`GET /looks/${LOOK_ID}`]: { ...draft, status: 'saved' },
  });
  await renderWithApi(<DraftLook id={LOOK_ID} presentation="saved" onClose={() => undefined} />);
  expect(
    await screen.findByRole('button', { name: new RegExp(lookbook.draft.pillDress) }),
  ).toBeTruthy();
  expect(screen.queryByText(consent.aiAskLookTitle)).toBeNull();
  expect(asked(calls, '/render')).toEqual([]);
});
