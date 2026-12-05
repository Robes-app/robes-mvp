'use client';

import { useToastLiftOver } from '@robes/ui';
import { type ReactNode, useRef } from 'react';

// A piece page's sticky footer (Shop tab design, 2 Dec: ShopPiece, WishlistPiece, OwnedPiece), as
// on a saved look: the state's one ink button across it, and the round white sparkle beside it
// where the state has one. Toasts rise above it. The page leaves room under its content with
// `pieceFooterRoom`. Native twin: mobile/src/features/wardrobe/PieceFooter.tsx.
export const pieceFooterRoom = 'pb-[calc(6.5rem+env(safe-area-inset-bottom))]';

export function PieceFooter({ children, beside }: { children: ReactNode; beside?: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  useToastLiftOver(bar);
  return (
    <div
      ref={bar}
      data-testid="piece-footer"
      className="fixed inset-x-0 bottom-0 z-30 border-hairline border-t-[0.5px] bg-bg pb-[max(1.375rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-full max-w-xl items-center gap-3 px-5 pt-3">
        <div className="flex min-w-0 flex-1 flex-col *:w-full">{children}</div>
        {beside}
      </div>
    </div>
  );
}
