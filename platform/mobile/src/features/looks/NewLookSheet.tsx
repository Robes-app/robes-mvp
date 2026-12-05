import { lookbook as copy } from '@robes/copy';
import { TileSheet } from '@robes/ui-native';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { useAiConsentGate } from '@/features/consent/AiConsent';

// The New Look sheet (Front Door PRD rev 3 §5.5): three doors on glass — Describe and From pieces
// open the draft drawer (the latter with the piece picker up), Photo the photo flow, after her yes
// to Google Gemini (the Agree sheet, once this one has gone). Twin of web
// components/looks/new-look-sheet.tsx.
export function NewLookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const go = (href: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(href);
  };
  const consent = useAiConsentGate();
  // iOS presents nothing over a sheet still leaving: the Agree sheet waits for this one to go.
  const photoNext = useRef(false);
  return (
    <>
      <TileSheet
        open={open}
        onClose={onClose}
        onClosed={() => {
          if (!photoNext.current) return;
          photoNext.current = false;
          consent.gate(() => router.push('/looks/photo'));
        }}
        title={copy.newLook}
        testID="new-look-sheet"
        tiles={[
          {
            icon: 'describe',
            label: copy.newLookSheet.describe,
            onPress: () => go('/looks/draft/new'),
            testID: 'new-look-describe',
          },
          {
            icon: 'camera',
            label: copy.newLookSheet.photo,
            onPress: () => {
              if (consent.agreed) return go('/looks/photo');
              photoNext.current = true;
              onClose();
            },
            testID: 'new-look-photo',
          },
          {
            icon: 'wardrobe',
            label: copy.newLookSheet.fromPieces,
            onPress: () => go({ pathname: '/looks/draft/[id]', params: { id: 'new', pick: '1' } }),
            testID: 'new-look-pieces',
          },
        ]}
      />
      {consent.ask}
    </>
  );
}
