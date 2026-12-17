import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Pressable, Text } from 'react-native';
import { TOAST_DEFAULT_DURATION, TOAST_FLASH_DURATION, TOAST_MIN_DURATION } from './scale';
import { type ToastOptions, ToastProvider, useToast, useToastLift } from './Toast';

function Trigger({ options }: { options: ToastOptions }) {
  const toast = useToast();
  return (
    <Pressable accessibilityRole="button" onPress={() => toast.show(options)}>
      <Text>Remove</Text>
    </Pressable>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('shows a message with an Undo action that runs and dismisses', async () => {
  const undo = jest.fn();
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await render(
    <ToastProvider>
      <Trigger options={{ message: 'Piece removed.', action: { label: 'Undo', onPress: undo } }} />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
  expect(screen.getByText('Piece removed.')).toBeTruthy();
  expect(announce).toHaveBeenCalledWith('Piece removed. Undo');
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(undo).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Piece removed.')).toBeNull();
});

test('a second line sits under the message and is read with it', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const view = jest.fn();
  await render(
    <ToastProvider>
      <Trigger
        options={{
          message: 'Saved to your lookbook.',
          body: '5 pieces added to your wishlist.',
          action: { label: 'View', onPress: view },
        }}
      />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
  expect(screen.getByText('5 pieces added to your wishlist.')).toBeTruthy();
  expect(announce).toHaveBeenCalledWith(
    'Saved to your lookbook. 5 pieces added to your wishlist. View',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'View' }));
  expect(view).toHaveBeenCalledTimes(1);
});

test('a plain toast leaves after the default, as on web', async () => {
  await render(
    <ToastProvider>
      <Trigger options={{ message: 'Saved.' }} />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
  await act(async () => {
    jest.advanceTimersByTime(TOAST_DEFAULT_DURATION - 1);
  });
  expect(screen.getByText('Saved.')).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(screen.queryByText('Saved.')).toBeNull();
});

test('an Undo toast stays up for at least 5 s even when asked for less', async () => {
  await render(
    <ToastProvider>
      <Trigger
        options={{
          message: 'Piece removed.',
          duration: 1000,
          action: { label: 'Undo', onPress: () => {} },
        }}
      />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
  await act(async () => {
    jest.advanceTimersByTime(TOAST_MIN_DURATION - 1);
  });
  expect(screen.getByText('Piece removed.')).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(screen.queryByText('Piece removed.')).toBeNull();
});

// An edit to a look flashes, Undo and all (Annie, 14 Dec: 6 s "feels much too long").
test('a look edit’s Undo toast flashes', async () => {
  await render(
    <ToastProvider>
      <Trigger
        options={{
          message: 'Removed from this look',
          flash: true,
          action: { label: 'Undo', onPress: () => {} },
        }}
      />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
  await act(async () => {
    jest.advanceTimersByTime(TOAST_FLASH_DURATION - 1);
  });
  expect(screen.getByText('Removed from this look')).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(screen.queryByText('Removed from this look')).toBeNull();
});

test('a newer toast replaces the old one and gets its own full duration', async () => {
  function Two() {
    const toast = useToast();
    return (
      <>
        <Pressable accessibilityRole="button" onPress={() => toast.show({ message: 'First.' })}>
          <Text>One</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => toast.show({ message: 'Second.' })}>
          <Text>Two</Text>
        </Pressable>
      </>
    );
  }
  await render(
    <ToastProvider>
      <Two />
    </ToastProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'One' }));
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Two' }));
  expect(screen.queryByText('First.')).toBeNull();
  // Past where the first would have gone, the second still has its own time left.
  await act(async () => {
    jest.advanceTimersByTime(3000);
  });
  expect(screen.getByText('Second.')).toBeTruthy();
});

test('useToast outside the provider fails loudly', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(render(<Trigger options={{ message: 'x' }} />)).rejects.toThrow(/ToastProvider/);
  error.mockRestore();
});

function Bar({ pt }: { pt: number }) {
  useToastLift(pt);
  return null;
}

test('a bar at the foot lifts the toast above it while it stands', async () => {
  const shown = (bar: boolean) => (
    <ToastProvider>
      {bar ? <Bar pt={80} /> : null}
      <Trigger options={{ message: 'Navy coat is on the look.' }} />
    </ToastProvider>
  );
  const view = await render(shown(true));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove' }));
  const frameStyle = () => [screen.getByTestId('toast-frame').props.style].flat(3);
  expect(frameStyle()).toEqual(expect.arrayContaining([expect.objectContaining({ bottom: 92 })]));
  await act(async () => view.rerender(shown(false)));
  expect(frameStyle()).toEqual(expect.arrayContaining([expect.objectContaining({ bottom: 40 })]));
});
