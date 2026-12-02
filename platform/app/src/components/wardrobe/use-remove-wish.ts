'use client';

import { queryKeys, useApiClient, useUndoableMutation } from '@robes/api-client/react';
import { wardrobe } from '@robes/copy';
import { useToast } from '@robes/ui';
import { errorCopy } from '@/lib/error-copy';
import { SHOP_WISHES_KEY, type ShopWishes, withoutWish } from '@/lib/shop-wishes';
import { withoutId } from '@/lib/wardrobe';

// A wish let go from the Wishlist or its own page: gone at once, with Undo in the toast. The Shop
// forgets it with the list (and takes it back on Undo), so the same piece's heart there empties.
// Native twin: useRemoveWish in mobile/src/features/wardrobe/wishlist.ts.
export function useRemoveWish() {
  const client = useApiClient();
  const toast = useToast();
  return useUndoableMutation('wishlist.delete', {
    optimistic: (args) => [
      { queryKey: queryKeys.route('wishlist.list'), update: withoutId(args.params.id) },
      {
        queryKey: SHOP_WISHES_KEY,
        update: (old) => withoutWish(args.params.id)(old as ShopWishes | undefined),
      },
    ],
    invalidate: () => [queryKeys.route('wishlist.list')],
    onError: (err) => toast({ message: errorCopy(err) }),
    undo: {
      onAvailable: (handle) =>
        toast({
          message: wardrobe.wishlist.removed,
          action: { label: wardrobe.undo, onAction: () => void handle.undo() },
        }),
      compensate: (args) => client.call('wishlist.restore', { params: { id: args.params.id } }),
    },
  });
}
