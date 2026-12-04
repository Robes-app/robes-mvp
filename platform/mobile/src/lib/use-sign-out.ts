import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { nativeAnalytics } from './analytics';
import { api } from './api';
import { authClient } from './auth-client';
import { unregisterPush } from './push';

export function useSignOut(): () => Promise<void> {
  const queryClient = useQueryClient();
  const router = useRouter();
  return useCallback(async () => {
    // While the session still exists, so the server knows whose device this was.
    await unregisterPush(api);
    // Offline, the request throws; Better Auth's Expo client has already wiped the stored session
    // before sending it, so she is signed out on this phone either way and must still leave
    // (launch audit, 4 Dec: Sign out did nothing with no signal). The server's session row
    // lapses on its own.
    try {
      await authClient.signOut();
    } catch {}
    // Forget the analytics identity with the session.
    nativeAnalytics.stop();
    // Cached responses belong to the previous user.
    queryClient.clear();
    router.replace('/sign-in');
  }, [queryClient, router]);
}
