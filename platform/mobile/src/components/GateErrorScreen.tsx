import { ui } from '@robes/copy';
import { EmptyState } from '@robes/ui-native';
import { View } from 'react-native';
import { errorMessage } from '@/lib/errors';

// The launch gate's failure (/me unread: offline, a server blip): the reason and a way on, where
// LoadingScreen's spinner would otherwise turn forever (launch audit, 4 Dec).
export function GateErrorScreen({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <View className="flex-1 justify-center bg-bg px-6" testID="gate-error">
      <EmptyState title={errorMessage(error)} action={{ label: ui.retry, onPress: onRetry }} />
    </View>
  );
}
