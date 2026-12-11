import { verifyUnsub } from '@robes/emails';
import { createMemoryMailer } from '@robes/mailer';
import { describe, expect, it, vi } from 'vitest';
import { sendReceiptMail, sendUnreadReceiptMail } from './receipt';

const NIALL = '11111111-1111-4111-8111-111111111111';
const held = { userId: NIALL as never, inboxId: 'inbox-1', retailer: 'Sézane', count: 2 };

function setup(prefs: Record<string, boolean> = {}) {
  const notifier = {
    recipient: vi.fn(async () => ({
      id: NIALL,
      email: 'niall@test.dev',
      notificationPrefs: prefs,
    })),
    claim: vi.fn(async () => true),
    release: vi.fn(async () => {}),
  };
  const mailer = createMemoryMailer();
  return {
    notifier,
    mailer,
    deps: { notifier, mailer, appUrl: 'https://app.test', unsubSecret: 's'.repeat(40) },
  };
}

describe('sendReceiptMail', () => {
  it('mails once with a receipts-only one-click unsubscribe', async () => {
    const { deps, mailer, notifier } = setup();
    expect(await sendReceiptMail(deps, held)).toBe(true);
    const [mail] = mailer.sent;
    expect(mail?.subject).toBe('Robes read your Sézane receipt.');
    expect(mail?.text).toContain('https://app.test/wardrobe/inbox?from=email');
    const token = decodeURIComponent(
      new URL(mail?.headers?.['List-Unsubscribe']?.slice(1, -1) ?? '').pathname.split('/').at(-1) ??
        '',
    );
    expect(verifyUnsub('s'.repeat(40), token)).toEqual({ userId: NIALL, pref: 'receipts' });
    expect(notifier.claim).toHaveBeenCalledWith(NIALL, 'receipt', 'inbox-1');
  });

  it('respects the receipts preference and the ledger', async () => {
    const off = setup({ receipts: false });
    expect(await sendReceiptMail(off.deps, held)).toBe(false);
    expect(off.mailer.sent).toEqual([]);
    const sent = setup();
    sent.notifier.claim.mockResolvedValue(false);
    expect(await sendReceiptMail(sent.deps, held)).toBe(false);
  });

  it('sends nothing, and claims nothing, while notify.receipt is off', async () => {
    const { deps, mailer, notifier } = setup();
    expect(await sendReceiptMail({ ...deps, on: async () => false }, held)).toBe(false);
    expect(
      await sendUnreadReceiptMail(
        { ...deps, on: async () => false },
        { userId: NIALL as never, providerId: 'ses:m-2' },
      ),
    ).toBe(false);
    expect(mailer.sent).toEqual([]);
    expect(notifier.claim).not.toHaveBeenCalled();
    expect(await sendReceiptMail({ ...deps, on: async () => true }, held)).toBe(true);
  });

  it('gives the claim back when the transport fails', async () => {
    const { deps, notifier } = setup();
    const failing = {
      ...deps,
      mailer: { send: vi.fn(async () => Promise.reject(new Error('down'))) },
    };
    await expect(sendReceiptMail(failing, held)).rejects.toThrow('down');
    expect(notifier.release).toHaveBeenCalledWith(NIALL, 'receipt', 'inbox-1');
  });
});

describe('sendUnreadReceiptMail', () => {
  const unread = { userId: NIALL as never, providerId: 'ses:m-1' };

  it('tells her once per forwarded mail why it is unread, and where to agree', async () => {
    const { deps, mailer, notifier } = setup();
    expect(await sendUnreadReceiptMail(deps, unread)).toBe(true);
    const [mail] = mailer.sent;
    expect(mail?.subject).toBe('Robes hasn’t read your receipt.');
    expect(mail?.text).toContain('Google Gemini');
    expect(mail?.text).toContain('https://app.test/you/receipts?from=email');
    expect(mail?.headers?.['List-Unsubscribe']).toBeDefined();
    expect(notifier.claim).toHaveBeenCalledWith(NIALL, 'receipt', 'unread:ses:m-1');
    notifier.claim.mockResolvedValue(false);
    expect(await sendUnreadReceiptMail(deps, unread)).toBe(false);
  });

  it('respects the receipts preference', async () => {
    const off = setup({ receipts: false });
    expect(await sendUnreadReceiptMail(off.deps, unread)).toBe(false);
    expect(off.mailer.sent).toEqual([]);
  });
});
