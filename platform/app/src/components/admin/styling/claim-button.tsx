'use client';

import { useApiMutation } from '@robes/api-client/react';
import { admin as copy } from '@robes/copy';
import { Button, useToast } from '@robes/ui';
import { useRouter } from 'next/navigation';

// Opens her set for this stylist, then the workbench (§5.1).
export function ClaimButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const toast = useToast();
  const claim = useApiMutation('stylist.claim', {
    onSuccess: ({ setId }) => router.push(`/admin/styling/sets/${setId}`),
    onError: () => toast({ message: copy.styling.claimFailed }),
  });
  return (
    <Button
      variant="outline"
      aria-label={`${copy.styling.claim}: ${name}`}
      loading={claim.isPending}
      onClick={() => claim.mutate({ params: { userId } })}
    >
      {copy.styling.claim}
    </Button>
  );
}
