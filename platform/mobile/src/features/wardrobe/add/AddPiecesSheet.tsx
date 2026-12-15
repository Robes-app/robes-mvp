import { useApi } from '@robes/api-client/react';
import { wardrobe } from '@robes/copy';
import type { AddDestination } from '@robes/core/add-flow';
import { Button, Field, PrimaryScope, TileSheet } from '@robes/ui-native';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { useAiConsentGate } from '@/features/consent/AiConsent';

const copy = wardrobe.addSheet;

// The Add pieces sheet (Front Door PRD rev 3 §4.6, §7.4): three tiles on glass — PASTE URL turns
// the sheet into Add from Link with the field inline (✓ reads the page), PHOTO the camera (over the
// draft the photograph files straight onto the look), FROM RECEIPT the Receipts with the count
// waiting on its corner. The sheet is the three tiles and nothing under them (Annie, 15 Nov, on
// the 3b reference: the quiet "Add without a photo" line made it too tall); a piece by hand is
// still there when a link can't be read. Photo and From receipt wait for her yes to Google Gemini
// (`useAiConsentGate`), asked once the sheet has gone. Web twin:
// app/src/components/wardrobe/add/add-pieces-sheet.tsx.
export function AddPiecesSheet({
  open,
  onClose,
  onPhoto,
  to = 'wardrobe',
  draft = false,
  gate,
}: {
  open: boolean;
  onClose: () => void;
  // The photo tile over the draft: the parent opens the camera once the sheet has gone. Without
  // it the tile opens the wardrobe's camera.
  onPhoto?: () => void;
  // Where the pieces go (the Wishlist tab's + files wishes).
  to?: AddDestination;
  // Over the draft the sheet reads "Add your pieces".
  draft?: boolean;
  // The parent's own consent gate (the draft's, which steps its dock aside for the Agree sheet).
  gate?: (open: () => void) => void;
}) {
  const router = useRouter();
  const consent = useAiConsentGate();
  const gated = gate ?? consent.gate;
  const inbox = useApi('inbox.list', undefined, { enabled: open });
  const receipts = inbox.data?.count ?? 0;
  const [link, setLink] = useState(false);
  const [url, setUrl] = useState('');
  // Every door waits for the sheet to have gone: iOS refuses to present over a dismissing modal,
  // and a screen pushed meanwhile is in the route but never on screen. Over a draft look that left
  // the draft's × and Home's Create answering nothing (Abby, TestFlight 0.10.0, 11 Dec).
  const next = useRef<Parameters<typeof router.push>[0] | null>(null);
  const go = (href: Parameters<typeof router.push>[0]) => {
    next.current = href;
    onClose();
  };
  // The camera (or the Agree sheet before it) waits for the sheet too; so does the Agree sheet
  // before the Receipts.
  const photoNext = useRef(false);
  const receiptNext = useRef(false);
  const close = () => {
    setLink(false);
    setUrl('');
    onClose();
  };
  const read = () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    setLink(false);
    setUrl('');
    go({ pathname: '/wardrobe/link', params: { to, url: trimmed } });
  };
  return (
    <>
      <TileSheet
        open={open}
        onClose={close}
        onClosed={() => {
          const href = next.current;
          next.current = null;
          if (href) router.push(href);
          if (receiptNext.current) {
            receiptNext.current = false;
            gated(() => router.push('/wardrobe/inbox'));
          }
          if (!photoNext.current) return;
          photoNext.current = false;
          gated(() => {
            if (onPhoto) onPhoto();
            else router.push({ pathname: '/wardrobe/camera', params: { to } });
          });
        }}
        title={link ? copy.linkTitle : draft ? copy.draftTitle : copy.titleTo[to]}
        testID="add-pieces-sheet"
        {...(link ? { selected: copy.pasteUrl } : {})}
        tiles={[
          {
            icon: 'link',
            label: copy.pasteUrl,
            onPress: () => setLink(true),
            testID: 'add-sheet-link',
          },
          {
            icon: 'camera',
            label: copy.photo,
            onPress: () => {
              photoNext.current = true;
              onClose();
            },
            testID: 'add-sheet-photo',
          },
          {
            icon: 'mail',
            label: copy.fromReceipt,
            onPress: () => {
              if (consent.agreed) return go('/wardrobe/inbox');
              receiptNext.current = true;
              onClose();
            },
            // A receipt is for pieces she bought: inactive while filing to the Wishlist.
            ...(to === 'wishlist' ? { disabled: true } : receipts ? { badge: receipts } : {}),
            testID: 'add-sheet-receipt',
          },
        ]}
      >
        {link ? (
          <PrimaryScope>
            <View className="gap-3">
              <Field
                label={copy.linkField}
                labelHidden
                autoFocus
                value={url}
                onChangeText={setUrl}
                placeholder={wardrobe.add.link.placeholder}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="go"
                onSubmitEditing={read}
                maxLength={2048}
                testID="add-sheet-url"
              />
              <Button
                disabled={url.trim() === ''}
                onPress={read}
                icon="check"
                testID="add-sheet-read"
              >
                {copy.linkGo}
              </Button>
            </View>
          </PrimaryScope>
        ) : null}
      </TileSheet>
      {gate ? null : consent.ask}
    </>
  );
}
