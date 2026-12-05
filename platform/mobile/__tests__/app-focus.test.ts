import { focusManager } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';
import { followAppFocus } from '../src/lib/app-focus';

// Launch audit, 4 Dec: reopened the next morning, Home still showed yesterday as today.
test('the app leaving and coming back to the foreground is what React Query calls focus', () => {
  let listener: ((state: AppStateStatus) => void) | undefined;
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, l) => {
    listener = l as (state: AppStateStatus) => void;
    return { remove } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  const heard = jest.fn();
  const unsubscribe = focusManager.subscribe(heard);

  followAppFocus();
  listener?.('background');
  expect(focusManager.isFocused()).toBe(false);
  listener?.('active');
  expect(focusManager.isFocused()).toBe(true);
  expect(heard).toHaveBeenLastCalledWith(true);

  unsubscribe();
  expect(remove).toHaveBeenCalled();
});
