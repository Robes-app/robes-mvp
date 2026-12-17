import type { Consents } from '@robes/contracts';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';
import { useAiConsentGate } from '../src/features/consent/AiConsent';
import { mockFetch, renderWithApi } from './support/api';

jest.mock('expo-router', () => jest.requireActual('./support/router').mockRouterModule);
jest.mock('../src/lib/auth-client', () => ({ authClient: { getCookie: () => null } }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const UNANSWERED: Consents = {
  analytics: null,
  replay: null,
  marketing_email: null,
  photo_analysis: null,
  look_sharing: null,
  recordings: null,
  ai_processing: null,
};

function Door({ onOpen }: { onOpen: () => void }) {
  const { gate, ask } = useAiConsentGate();
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => gate(onOpen)}>
        <Text>Photo</Text>
      </Pressable>
      {ask}
    </>
  );
}

// Her answer held back, so the door is tapped before it has loaded (e2e, 16 Dec 2026).
function held() {
  let answer: (consents: Consents) => void = () => {};
  const reply = new Promise<Consents>((resolve) => {
    answer = resolve;
  });
  return { reply, answer: (consents: Consents) => act(() => answer(consents)) };
}

test('a tap before her yes has loaded waits, then opens the door without asking', async () => {
  const consents = held();
  mockFetch({ 'GET /me/consents': () => consents.reply });
  const onOpen = jest.fn();
  await renderWithApi(<Door onOpen={onOpen} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Photo' }));
  expect(onOpen).not.toHaveBeenCalled();
  expect(screen.queryByTestId('ai-consent-agree')).toBeNull();

  await consents.answer({ ...UNANSWERED, ai_processing: true });
  await waitFor(() => expect(onOpen).toHaveBeenCalledTimes(1));
  expect(screen.queryByTestId('ai-consent-agree')).toBeNull();
});

test('a tap before her answer has loaded asks once it is known to be no', async () => {
  const consents = held();
  mockFetch({ 'GET /me/consents': () => consents.reply });
  const onOpen = jest.fn();
  await renderWithApi(<Door onOpen={onOpen} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Photo' }));
  expect(screen.queryByTestId('ai-consent-agree')).toBeNull();

  await consents.answer(UNANSWERED);
  expect(await screen.findByTestId('ai-consent-agree')).toBeTruthy();
  expect(onOpen).not.toHaveBeenCalled();
});

test('when her answer cannot be read, the door asks rather than opening', async () => {
  mockFetch({});
  const onOpen = jest.fn();
  await renderWithApi(<Door onOpen={onOpen} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Photo' }));
  expect(await screen.findByTestId('ai-consent-agree')).toBeTruthy();
  expect(onOpen).not.toHaveBeenCalled();
});
