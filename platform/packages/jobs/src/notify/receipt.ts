import { NotificationPrefs } from '@robes/contracts';
import { notify as copy } from '@robes/copy';
import type { SystemRepositories } from '@robes/db';
import { renderEmail, signUnsub } from '@robes/emails';
import type { Mailer } from '@robes/mailer';
import type { HeldReceipt, UnreadReceipt } from '../receipts/ingest';

export interface ReceiptMailDeps {
  notifier: Pick<SystemRepositories['notifier'], 'recipient' | 'claim' | 'release'>;
  mailer: Mailer;
  appUrl: string;
  unsubSecret: string;
  // The `notify.receipt` switch (Admin › Flags); without it the note is on.
  on?: (() => Promise<boolean>) | undefined;
}

// "Robes read your Zara receipt." Once per held row (ledger kind 'receipt', ref = inbox id);
// skipped when she turned receipts off or her address is suppressed.
export function sendReceiptMail(deps: ReceiptMailDeps, held: HeldReceipt): Promise<boolean> {
  return sendReceiptNote(deps, held.userId, held.inboxId, {
    subject: copy.receipt.subject(held.retailer),
    heading: copy.receipt.heading(held.retailer),
    body: copy.receipt.body(held.count),
    cta: { label: copy.receipt.cta(held.count), path: '/wardrobe/inbox?from=email' },
  });
}

// "Robes hasn't read your receipt." when one arrives before her yes to Google Gemini reading it:
// once per forwarded message (ledger kind 'receipt', ref `unread:` + its provider id), its link to
// You › Receipts, where the box and Agree stand in place of her address.
export function sendUnreadReceiptMail(
  deps: ReceiptMailDeps,
  unread: UnreadReceipt,
): Promise<boolean> {
  return sendReceiptNote(deps, unread.userId, `unread:${unread.providerId}`, {
    subject: copy.receiptUnread.subject,
    heading: copy.receiptUnread.heading,
    body: copy.receiptUnread.body,
    cta: { label: copy.receiptUnread.cta, path: '/you/receipts?from=email' },
  });
}

async function sendReceiptNote(
  deps: ReceiptMailDeps,
  userId: string,
  ref: string,
  note: { subject: string; heading: string; body: string; cta: { label: string; path: string } },
): Promise<boolean> {
  if (deps.on && !(await deps.on())) return false;
  const user = await deps.notifier.recipient(userId);
  if (!user) return false;
  if (!NotificationPrefs.parse(user.notificationPrefs ?? {}).receipts) return false;
  if (!(await deps.notifier.claim(userId, 'receipt', ref))) return false;
  const token = signUnsub(deps.unsubSecret, userId, 'receipts');
  const unsubPage = new URL(`/unsubscribe?t=${encodeURIComponent(token)}`, deps.appUrl).toString();
  const oneClick = new URL(`/api/v1/public/unsub/${encodeURIComponent(token)}`, deps.appUrl);
  const subject = note.subject;
  const { html, text } = renderEmail({
    heading: note.heading,
    body: note.body,
    cta: { label: note.cta.label, url: new URL(note.cta.path, deps.appUrl).toString() },
    notice: copy.receipt.notice,
    unsubUrl: unsubPage,
    unsubLabel: copy.unsubLabel,
    privacyUrl: new URL('/legal/privacy', deps.appUrl).toString(),
    privacyLabel: copy.privacyLabel,
  });
  try {
    await deps.mailer.send({
      to: user.email,
      subject,
      html,
      text,
      headers: {
        'List-Unsubscribe': `<${oneClick.toString()}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });
  } catch (err) {
    await deps.notifier.release(userId, 'receipt', ref);
    throw err;
  }
  return true;
}
