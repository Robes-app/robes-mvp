import { compareVersions } from '@robes/contracts';
import Constants from 'expo-constants';

// EXPO_PUBLIC_* values are inlined at build time; they are public config, never secrets.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3300';
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';
// Legal pages are served by the web app, which shares the API origin.
export const LEGAL_URLS = { terms: `${API_URL}/legal/terms`, privacy: `${API_URL}/legal/privacy` };

// Publishable keys, not secrets. Unset → analytics and error reporting stay off.
export const APP_ENV = process.env.EXPO_PUBLIC_APP_ENV ?? 'dev';
const posthogKey = process.env.EXPO_PUBLIC_POSTHOG_KEY;
export const POSTHOG = posthogKey
  ? {
      key: posthogKey,
      host: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com',
      environment: APP_ENV,
    }
  : null;

// The build variant's URL scheme (app.config.ts): robes, robes-staging or robes-dev.
const scheme = Constants.expoConfig?.scheme;
export const APP_SCHEME = (Array.isArray(scheme) ? scheme[0] : scheme) ?? 'robes';

// Where "Update" goes when the server needs a newer app (426). A 0.x build came from TestFlight,
// and the store page answers 404 until the App Store release, so it opens TestFlight; a
// production build from 1.0.0 on is the store's, and opens its page (an App Store user may have
// no TestFlight: the 426 screen would be a dead end). Staging and dev builds stay on TestFlight.
export const APP_STORE_URL = 'itms-apps://apps.apple.com/app/id6831989422';
export const TESTFLIGHT_URL = 'itms-beta://';
export function updateUrl(env: string, version: string): string {
  return env === 'production' && compareVersions(version, '1.0.0') >= 0
    ? APP_STORE_URL
    : TESTFLIGHT_URL;
}
export const UPDATE_URL = updateUrl(APP_ENV, APP_VERSION);
