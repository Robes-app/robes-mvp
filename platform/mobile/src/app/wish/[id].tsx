import { useLocalSearchParams } from 'expo-router';
import { StackScreen } from '@/components/StackScreen';
import { WishDetail } from '@/features/wardrobe/WishDetail';

// A wish's page (Front Door PRD rev 3 §7.3): the piece's anatomy. `style=1` (from a Shop piece's
// sparkle) opens it with the style box up.
export default function WishScreen() {
  const { id, style } = useLocalSearchParams<{ id: string; style?: string }>();
  return (
    <StackScreen>
      <WishDetail id={id} styling={style === '1'} />
    </StackScreen>
  );
}
