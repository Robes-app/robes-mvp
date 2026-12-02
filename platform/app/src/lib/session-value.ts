'use client';

import { type QueryKey, useQuery, useQueryClient } from '@tanstack/react-query';

// A value kept for the visit in the react-query cache under one fixed key, so every screen that
// reads it agrees and it is still there when she comes back to a page. Never fetched, never
// collected; a reload starts it over.
export function useSessionValue<T>(queryKey: QueryKey, initial: T): [T, (next: T) => void] {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey,
    queryFn: () => queryClient.getQueryData<T>(queryKey) ?? initial,
    initialData: initial,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
  // `initialData` means there is always a value.
  return [data as T, (next) => queryClient.setQueryData(queryKey, next)];
}
