'use client';

import { useApi } from '@robes/api-client/react';
import { wardrobe } from '@robes/copy';
import type { AddDestination } from '@robes/core/add-flow';
import { Button, Field, TileSheet } from '@robes/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useAiConsent, useAiConsentGate } from '@/components/consent/ai-consent';
import { cameraHref } from '@/lib/add-flow';
import { PHOTO_ACCEPT } from '@/lib/upload';

const copy = wardrobe.addSheet;

// The sheet's open state on the Wardrobe and the Wishlist: up while the address carries `?add=`
// (addPiecesHref: the old /wardrobe/add, a way in's back, Add another), which closing clears.
export function useAddPiecesOpen(): [boolean, (open: boolean) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const asked = params.get('add') !== null;
  const [open, setOpen] = useState(asked);
  useEffect(() => {
    if (asked) setOpen(true);
  }, [asked]);
  const set = (next: boolean) => {
    setOpen(next);
    if (!next && asked) router.replace(pathname, { scroll: false });
  };
  return [open, set];
}

// The Add pieces sheet (Front Door PRD rev 3 §4.6, §7.4): three tiles on glass — PASTE URL turns
// the sheet into Add from Link with the field inline (✓ reads the page), PHOTO the file picker
// (over the draft the photograph files straight onto the look; elsewhere it opens the camera
// flow), FROM RECEIPT the Receipts with the count waiting on its corner. The tiles and nothing
// under them (Annie, 15 Nov, 3b: the "Add without a photo" line made it too tall). Native twin: mobile/src/features/wardrobe/add/AddPiecesSheet.tsx.
export function AddPiecesSheet({
  open,
  onClose,
  onPhoto,
  to = 'wardrobe',
  draft = false,
}: {
  open: boolean;
  onClose: () => void;
  // The photo tile over the draft: the photograph she picks. Without it the tile opens the
  // wardrobe's camera flow.
  onPhoto?: (file: File) => void;
  // Where the pieces go (the Wishlist tab's + files wishes).
  to?: AddDestination;
  // Over the draft the sheet reads "Add your pieces".
  draft?: boolean;
}) {
  const router = useRouter();
  const inbox = useApi('inbox.list', undefined, { enabled: open });
  const receipts = inbox.data?.count ?? 0;
  const camera = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState(false);
  const [url, setUrl] = useState('');
  const close = () => {
    setLink(false);
    setUrl('');
    onClose();
  };
  const go = (href: string) => {
    close();
    router.push(href);
  };
  // Her yes to Gemini comes before her first photo or receipt (App Store 5.1.2(i)): until it is
  // on her account the sheet gives way to the ask, and the door opens on Agree.
  const consent = useAiConsentGate();
  const { agreed } = useAiConsent();
  const door = (open: () => void) => {
    if (!agreed) close();
    consent.gate(open);
  };
  const read = (event?: FormEvent) => {
    event?.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    go(`/wardrobe/link?to=${to}&url=${encodeURIComponent(trimmed)}`);
  };
  return (
    <>
      <TileSheet
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
        title={link ? copy.linkTitle : draft ? copy.draftTitle : copy.titleTo[to]}
        {...(link ? { selected: copy.pasteUrl } : {})}
        tiles={[
          {
            icon: 'link',
            label: copy.pasteUrl,
            onClick: () => setLink(true),
            testId: 'add-sheet-link',
          },
          {
            icon: 'camera',
            label: copy.photo,
            onClick: () =>
              door(() => {
                if (onPhoto) camera.current?.click();
                else go(cameraHref(to));
              }),
            testId: 'add-sheet-photo',
          },
          {
            icon: 'mail',
            label: copy.fromReceipt,
            onClick: () => door(() => go('/wardrobe/inbox')),
            // A receipt is for pieces she bought: inactive while filing to the Wishlist.
            ...(to === 'wishlist' ? { disabled: true } : receipts ? { badge: receipts } : {}),
            testId: 'add-sheet-receipt',
          },
        ]}
      >
        {link ? (
          <form onSubmit={read} className="flex flex-col gap-3">
            <Field
              label={copy.linkField}
              name="url"
              type="url"
              inputMode="url"
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={wardrobe.add.link.placeholder}
              maxLength={2048}
              data-testid="add-sheet-url"
            />
            <Button type="submit" variant="primary" block disabled={url.trim() === ''}>
              {copy.linkGo}
            </Button>
          </form>
        ) : null}
      </TileSheet>
      {onPhoto ? (
        <input
          ref={camera}
          type="file"
          accept={PHOTO_ACCEPT}
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            close();
            onPhoto(f);
          }}
        />
      ) : null}
      {consent.ask}
    </>
  );
}
