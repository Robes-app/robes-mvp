import { useLocalSearchParams } from 'expo-router';
import { StackScreen } from '@/components/StackScreen';
import { ShopPiece } from '@/features/shop/ShopPiece';
import { FeatureGate } from '@/lib/features';

// A Shop piece's page (Shop tab design, 2 Dec), pushed from the Shop's results beside the wish
// and piece pages; web /wardrobe/shop/:id. Shut with the Shop.
export default function ShopPieceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <FeatureGate flag="shop">
      <StackScreen>
        <ShopPiece id={id} />
      </StackScreen>
    </FeatureGate>
  );
}
