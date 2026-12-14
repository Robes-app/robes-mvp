import type { ApiClient } from '@robes/api-client';
import { queryKeys, useApi } from '@robes/api-client/react';
import type { Me } from '@robes/contracts';
import { countryOfStorefront } from '@robes/core/country';
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { requireOptionalNativeModule } from 'expo';
import { useEffect, useMemo } from 'react';
import { api } from './api';
import { authClient } from './auth-client';

// Her home country starts from her App Store (home country, 14 Dec 2026): the store her Apple
// account downloads from, wherever she is standing. The native half is modules/robes-storefront
// (StoreKit); it exists only in a development or store build on an iPhone, and everywhere else
// (Android, Expo Go, the tests) her timezone stands in, as before. The server keeps it only while
// she has no country of her own, so her pick in Account always stands. iPhone only: the web has
// no store to read.

interface NativeStorefront {
  countryCode(): Promise<string | null>;
}

const native = requireOptionalNativeModule<NativeStorefront>('RobesStorefront');

// Her App Store's country code ("USA"), or null: no store, a store Robes does not open in, or
// the read failed. Never throws.
export async function readStorefront(
  read: (() => Promise<string | null>) | null = native ? () => native.countryCode() : null,
): Promise<string | null> {
  if (!read) return null;
  try {
    const code = await read();
    return countryOfStorefront(code) ? code : null;
  } catch {
    return null;
  }
}

// Sends her store's country once per launch and keeps the profile it gets back; her facts are
// read again when the country moved, since they open in its units.
export function storefrontSender(
  client: ApiClient,
  queryClient: QueryClient,
  read: () => Promise<string | null> = readStorefront,
): () => Promise<void> {
  let sent = false;
  return async () => {
    if (sent) return;
    sent = true;
    const storefront = await read();
    if (!storefront) return;
    try {
      const before = queryClient.getQueryData<Me>(queryKeys.call('me.get'))?.country;
      const me = await client.call('me.update', { input: { storefront } });
      queryClient.setQueryData<Me>(queryKeys.call('me.get'), me);
      if (me.country !== before) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.call('me.dna.get') });
      }
    } catch {
      // A guess only: her timezone still stands in, and the next launch asks again.
      sent = false;
    }
  };
}

// Mounted once at the root beside TimeZoneSync: on sign-in (her profile's first load).
export function StorefrontSync({
  client = api,
  read,
}: {
  client?: ApiClient;
  read?: () => Promise<string | null>;
}): null {
  const queryClient = useQueryClient();
  const signedIn = Boolean(authClient.useSession().data);
  const loaded = useApi('me.get', undefined, { enabled: signedIn }).isSuccess;
  const sync = useMemo(
    () => storefrontSender(client, queryClient, read),
    [client, queryClient, read],
  );

  useEffect(() => {
    if (signedIn && loaded) void sync();
  }, [sync, signedIn, loaded]);

  return null;
}
