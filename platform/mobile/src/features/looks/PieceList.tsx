import type { ReactNode } from 'react';
import { View } from 'react-native';
import { CardRows } from '@/features/wardrobe/PieceCard';

// The garments in a look as the Front Door canvas draws them (PRD §6.1): each row its own lifted
// card (RackRowCard), 3pt apart. The Rack card under it adds a piece (DraftLook's Rack). Web twin: app/src/components/looks/piece-list.tsx.
export function PieceList({
  children,
  empty,
  testID,
}: {
  children: ReactNode;
  empty?: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID ?? 'piece-list'} className="gap-2.5">
      <CardRows>{children}</CardRows>
      {empty}
    </View>
  );
}
