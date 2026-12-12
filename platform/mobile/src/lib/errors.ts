import { failureShown, isApiClientError } from '@robes/api-client';
import { errors } from '@robes/copy';
import { useEffect } from 'react';
import { report } from './report';

// Maps any failure to the user-facing line for its API error code, and reports it (every caught
// failure she sees passes through here; uncaught ones are autocaptured).
export function errorMessage(err: unknown): string {
  report(err, 'errorMessage');
  return isApiClientError(err) ? errors[err.code] : errors.internal;
}

// Whether a read's failure takes the screen (failureShown: a refetch that fails keeps what she
// has, unless the server says it is gone). A failure kept off the screen is still reported, so
// it is never silent. Web twin: failureShown in look-view.tsx and draft-look.tsx.
export function useShownFailure(query: {
  isError: boolean;
  error: unknown;
  data: unknown;
}): boolean {
  const shown = failureShown(query);
  const kept = query.isError && !shown;
  useEffect(() => {
    if (kept) report(query.error, 'refetch');
  }, [kept, query.error]);
  return shown;
}
