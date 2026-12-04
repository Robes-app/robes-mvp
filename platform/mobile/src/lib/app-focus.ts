import { focusManager } from '@tanstack/react-query';
import { AppState } from 'react-native';

// React Query hears a browser tab's focus by itself, never an app's: until told, the app
// counts as focused for good, so a phone reopened the next morning showed yesterday as today
// until she pulled (launch audit, 4 Dec). Back in the foreground, every stale query on screen
// reads again (an error screen too); in the background, polling rests. The web needs no twin.
// Online state is left alone on purpose: told she is offline, React Query pauses a request
// rather than failing it, and the launch gate's Try again would turn back into a spinner.
export function followAppFocus(): void {
  focusManager.setEventListener((setFocused) => {
    const sub = AppState.addEventListener('change', (state) => setFocused(state === 'active'));
    return () => sub.remove();
  });
}
