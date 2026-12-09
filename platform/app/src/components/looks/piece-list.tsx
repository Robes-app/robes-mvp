'use client';

import type { ReactNode } from 'react';

// The garments in a look as the Front Door canvas draws them (PRD §6.1): each row its own lifted
// card (RackRowCard), 3px apart. The Rack card under it adds a piece (draft-look's Rack). Native twin: mobile/src/features/looks/PieceList.tsx.
export function PieceList({
  children,
  empty,
  label,
}: {
  children: ReactNode;
  empty?: ReactNode;
  label?: string;
}) {
  return (
    <div data-testid="piece-list" className="flex flex-col gap-2.5">
      <ul aria-label={label} className="flex flex-col gap-[3px] empty:hidden">
        {children}
      </ul>
      {empty}
    </div>
  );
}
