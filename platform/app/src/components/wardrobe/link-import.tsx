'use client';

import { useApiMutation } from '@robes/api-client/react';
import { wardrobe } from '@robes/copy';
import { isShopRefusal, isTerminalJobStatus, LINK_IMPORT_LIMIT_MS } from '@robes/core/jobs';
import { pastedShop } from '@robes/core/wardrobe';
import { Icon } from '@robes/icons/web';
import { Button, ErrorText, Eyebrow, Heading } from '@robes/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { useAiConsentGate } from '@/components/consent/ai-consent';
import { PinnedAction } from '@/components/pinned-action';
import type { AddDestination } from '@/lib/add-flow';
import { errorCopy } from '@/lib/error-copy';
import { useJob } from '@/lib/use-job';

const copy = wardrobe.add.link;

// Paste a link (design "Add Piece — Handoff", redline 04): the URL field with Paste inside it
// (the link is almost always on the clipboard) and a clear ×, one line on where the piece goes
// (chosen on the Add pieces sheet), and "Read the page" pinned at the foot. The isolated fetcher
// reads the page (SEC-40), then Review opens on the piece — nothing files before it; a page that
// can't be read keeps her here. A shop that refuses us (403) gets the blocked card (link import
// handoff, 16 Dec 2026, board A): its web address, one line, and Add a screenshot in place of
// Read the page; a read with no answer after LINK_IMPORT_LIMIT_MS stops spinning and offers the
// same. Native twin: features/wardrobe/LinkImport.tsx.
export function LinkImport({
  initial: to,
  url: given = null,
  entry = 'add_pieces',
}: {
  initial: AddDestination;
  // A link pasted on the Add pieces sheet (PRD rev 3 §7.4) or the Shop's box arrives here and is
  // read at once.
  url?: string | null;
  entry?: 'add_pieces' | 'shop';
}) {
  const router = useRouter();
  const inputId = useId();
  const field = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(given ?? '');
  const [canPaste, setCanPaste] = useState(false);
  const start = useApiMutation('imports.link');
  const { track } = useAnalytics().analytics;
  const consent = useAiConsentGate();
  // The link last sent to be read; each send is a new value, so the time limit starts afresh.
  const [sent, setSent] = useState<{ url: string } | null>(null);
  const [late, setLate] = useState(false);
  const { job, connection } = useJob(start.data?.jobId ?? null);
  const settled = !!job && isTerminalJobStatus(job.status);
  const inboxId = job?.status === 'succeeded' ? job.output.inboxId : undefined;
  const failed = (settled && !inboxId) || connection === 'unavailable';
  const working = start.isPending || (!!start.data && !settled && !failed);
  // She changed the link since it was sent: what that read said no longer stands.
  const stale = !!sent && url.trim() !== sent.url;
  const timedOut = late && working && !stale;
  const reading = working && !late;
  const blocked = settled && isShopRefusal(job?.error) && !stale;
  const shop = sent ? pastedShop(sent.url) : null;
  const domain = shop?.domain ?? '';

  function read(link: string) {
    setLate(false);
    setSent({ url: link });
    const started = pastedShop(link)?.domain;
    if (started) track('link_import_started', { domain: started, entry });
    start.mutate({ input: { url: link, as: to } });
  }

  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setLate(true), LINK_IMPORT_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [sent]);
  useEffect(() => {
    if (blocked && domain) track('link_import_blocked', { domain, entry });
  }, [blocked, domain, entry, track]);
  useEffect(() => {
    if (timedOut && domain) track('link_import_timeout', { domain, entry });
  }, [timedOut, domain, entry, track]);

  const screenshot = () => consent.gate(() => router.replace(`/wardrobe/camera?to=${to}`));

  // Paste needs the clipboard API; without it the field takes the keyboard's own paste.
  useEffect(() => setCanPaste(typeof navigator.clipboard?.readText === 'function'), []);

  useEffect(() => {
    if (inboxId) router.replace(`/wardrobe/review?to=${to}&link=${inboxId}`);
  }, [inboxId, router, to]);
  const handed = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the link she arrived with, once.
  useEffect(() => {
    if (!given?.trim() || handed.current) return;
    handed.current = true;
    read(given.trim());
  }, [given]);

  async function paste() {
    const text = (await navigator.clipboard.readText().catch(() => '')).trim();
    if (text) setUrl(text);
    else field.current?.focus();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (blocked || timedOut) screenshot();
    else if (url.trim()) read(url.trim());
  }

  const empty = url.trim() === '';
  return (
    <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-md flex-col gap-5">
      <header className="flex flex-col gap-2">
        <Eyebrow>{copy.eyebrow}</Eyebrow>
        <Heading level={1} size="lg">
          {copy.title} <em>{copy.wink}</em>
        </Heading>
      </header>
      <div className="flex flex-col gap-2">
        <label
          htmlFor={inputId}
          className="font-sans text-ink-faint text-xs uppercase tracking-[0.22em]"
        >
          {copy.label}
        </label>
        <div className="flex min-h-12 items-center rounded-crisp border border-hairline bg-surface-raised pl-4 focus-within:border-ink-muted focus-within:outline-[1.5px] focus-within:outline-focus-ring focus-within:outline-offset-2">
          <input
            ref={field}
            id={inputId}
            name="url"
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={copy.placeholder}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            maxLength={2048}
            className="min-w-0 flex-1 bg-transparent py-3 font-sans text-base text-ink outline-none placeholder:text-ink-faint"
          />
          {empty ? (
            canPaste ? (
              <button
                type="button"
                onClick={() => void paste()}
                className="mr-1 inline-flex min-h-11 items-center px-2"
              >
                <span className="rounded-pill border border-hairline bg-surface-raised px-3 py-1 font-sans text-ink text-xs">
                  {copy.paste}
                </span>
              </button>
            ) : null
          ) : (
            <button
              type="button"
              aria-label={copy.clear}
              onClick={() => {
                setUrl('');
                field.current?.focus();
              }}
              className="inline-flex size-11 items-center justify-center text-ink-faint hover:text-ink"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>
      </div>
      {start.isError ? (
        <ErrorText>{errorCopy(start.error)}</ErrorText>
      ) : blocked ? (
        <section
          role="alert"
          className="flex flex-col gap-1.5 rounded-card border-[0.5px] border-rule-mid bg-surface-raised p-5"
        >
          <Heading level={2} size="md">
            {copy.blocked(shop?.address ?? '')}
          </Heading>
          <p className="font-display text-ink-muted text-lg italic leading-snug">
            {copy.blockedLine}
          </p>
        </section>
      ) : failed || timedOut ? (
        <p role="alert" className="font-sans text-ink-muted text-sm">
          {copy.failed}
          {timedOut ? null : (
            <>
              {' '}
              <button
                type="button"
                onClick={() => field.current?.focus()}
                className="text-ink underline underline-offset-4 focus-visible:outline-[1.5px] focus-visible:outline-focus-ring"
              >
                {copy.fixIt}
              </button>
              {' · '}
              <Link
                href={`/wardrobe/manual?to=${to}`}
                className="text-ink underline underline-offset-4 focus-visible:outline-[1.5px] focus-visible:outline-focus-ring"
              >
                {wardrobe.add.review.fillIn}
              </Link>
            </>
          )}
        </p>
      ) : null}
      {/* Where it files, under the card (board A); the link files it to the other place, in
          place (twin of native LinkImport's). */}
      <div className="flex items-center justify-between gap-3 font-sans text-ink-muted text-sm">
        <span>{copy.filingTo[to]}</span>
        <Link
          // Only `to`: a `url` in the address is read at once. What she typed stays in the field.
          href={`/wardrobe/link?to=${to === 'wishlist' ? 'wardrobe' : 'wishlist'}`}
          replace
          scroll={false}
          className="text-ink underline underline-offset-4 focus-visible:outline-[1.5px] focus-visible:outline-focus-ring"
        >
          {copy.switchTo[to]}
        </Link>
      </div>
      <PinnedAction>
        {blocked || timedOut ? (
          <>
            <Button type="submit" variant="primary" block>
              {copy.addScreenshot}
            </Button>
            <Button
              type="button"
              variant="quiet"
              block
              onClick={() => router.replace(`/wardrobe/manual?to=${to}`)}
            >
              {wardrobe.add.review.fillIn}
            </Button>
          </>
        ) : (
          <Button
            type="submit"
            variant="primary"
            block
            disabled={empty || reading}
            loading={reading}
            loadingLabel={copy.reading}
          >
            {copy.read}
          </Button>
        )}
      </PinnedAction>
      {consent.ask}
    </form>
  );
}
