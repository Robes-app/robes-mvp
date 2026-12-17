'use client';

import { queryKeys, useApi } from '@robes/api-client/react';
import { consent as copy, ui } from '@robes/copy';
import { Button, Drawer, ErrorText } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { AgreeBox } from './agree-box';

// Her yes to Google Gemini reading her photos, receipts and sizes (`ai_processing`; App Store
// 5.1.2(i), 4 Dec 2026). It is read fresh from the server, which refuses a photo without it, and
// saved through the analytics provider so You › Your data shows it at once.
// Native twin: mobile/src/features/consent/AiConsent.tsx.
export function useAiConsent(): {
  known: boolean;
  settled: boolean;
  agreed: boolean;
  agree: () => Promise<boolean>;
  answer: (yes: boolean) => Promise<boolean>;
} {
  const queryClient = useQueryClient();
  const { updateConsents } = useAnalytics();
  const { data, isError } = useApi('me.consents.get');
  async function answer(yes: boolean) {
    const ok = await updateConsents({ ai_processing: yes });
    if (ok) await queryClient.invalidateQueries({ queryKey: queryKeys.call('me.consents.get') });
    return ok;
  }
  return {
    known: data !== undefined,
    // Her answer is known, or reading it failed (then the ask is shown, the safe default).
    settled: data !== undefined || isError,
    agreed: data?.ai_processing === true,
    agree: () => answer(true),
    answer,
  };
}

// The box with its line, ending on Privacy.
export function AiConsentBox({
  ticked,
  onToggle,
  label = copy.aiAgree,
}: {
  ticked: boolean;
  onToggle: (ticked: boolean) => void;
  label?: string;
}) {
  return (
    <AgreeBox
      agreed={ticked}
      label={label}
      onToggle={onToggle}
      privacy={
        <Link
          href="/legal/privacy"
          target="_blank"
          className="text-ink-faint underline underline-offset-4"
        >
          {copy.aiPrivacy}
        </Link>
      }
    />
  );
}

// A photo door outside onboarding: `gate(open)` opens the door at once once her yes is on her
// account; before it, the one Agree step comes first (the box, then Agree), and the door opens
// once the yes is saved. A tap before her answer has loaded waits for it, so a yes already on her
// account never shows the ask (e2e, 16 Dec 2026: a tap right after a reload asked again). Render
// `ask` beside the door.
// `look` is a look she asks Robes for, whose words and style go to Google Gemini as a photo does
// (Annie, 16 Dec 2026: onboarding skipped without the tick, then a look asked for unasked).
export type AiDoor = 'photo' | 'look';
export function useAiConsentGate(): {
  gate: (open: () => void, door?: AiDoor) => void;
  ask: ReactNode;
  agreed: boolean;
  // Her answer has loaded and it is not a yes: nothing of hers is drawn unasked.
  refused: boolean;
  // The same, read at the moment of asking (a yes just given counts before the next render).
  mayDraw: () => boolean;
  asking: boolean;
} {
  const { settled, agreed, agree } = useAiConsent();
  const refused = settled && !agreed;
  const no = useRef(refused);
  no.current = refused;
  const [asking, setAsking] = useState(false);
  const [door, setDoor] = useState<AiDoor>('photo');
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  const [ticked, setTicked] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const pending = useRef<(() => void) | null>(null);

  const close = () => {
    pending.current = null;
    setAsking(false);
    setTicked(false);
    setStatus('idle');
  };

  async function confirm() {
    setStatus('saving');
    if (!(await agree())) return setStatus('failed');
    no.current = false;
    const open = pending.current;
    close();
    open?.();
  }

  useEffect(() => {
    if (!waiting || !settled) return;
    setWaiting(null);
    if (agreed) return waiting();
    pending.current = waiting;
    setAsking(true);
  }, [waiting, settled, agreed]);

  return {
    gate(open, at = 'photo') {
      if (agreed) return open();
      setDoor(at);
      if (!settled) return setWaiting(() => open);
      pending.current = open;
      setAsking(true);
    },
    agreed,
    refused,
    mayDraw: () => !no.current,
    asking,
    ask: (
      <Drawer
        open={asking}
        title={door === 'look' ? copy.aiAskLookTitle : copy.aiAskTitle}
        onClose={close}
        closeLabel={ui.close}
        done={null}
        testId="ai-consent"
        footer={
          <Button
            block
            variant="primary"
            disabled={!ticked}
            loading={status === 'saving'}
            onClick={() => void confirm()}
          >
            {copy.aiAskGo}
          </Button>
        }
      >
        <div className="flex flex-col gap-3 px-5 pb-2">
          <AiConsentBox
            ticked={ticked}
            onToggle={setTicked}
            {...(door === 'look' ? { label: copy.aiAgreeLook } : {})}
          />
          {status === 'failed' ? <ErrorText>{copy.failed}</ErrorText> : null}
        </div>
      </Drawer>
    ),
  };
}

// An onboarding photo step (design "Gemini consent — onboarding uploads", 4 Dec): the box sits
// above the step's one action until her yes is on her account, and the action waits for the tick.
// Her tick is her answer and is saved the moment she gives it, whether she goes on or skips
// (Annie, 15 Dec 2026: a tick then Skip was lost); the box stays, ticked, on the step she ticked it
// on, and untick there takes it back. Once she has said yes, the next step shows no box at all.
// `asking` is true until her yes is on her account. Native twin: useAiConsentStep in AiConsent.tsx.
export function useAiConsentStep(): {
  box: ReactNode;
  asking: boolean;
  blocked: boolean;
  saving: boolean;
  start: (open: () => void) => void;
} {
  const { known, agreed, answer } = useAiConsent();
  const [here, setHere] = useState(false);
  const [ticked, setTicked] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const pending = useRef<Promise<boolean> | null>(null);
  const shown = (known && !agreed) || here;

  function toggle(yes: boolean) {
    setHere(true);
    setTicked(yes);
    setStatus('saving');
    const save = answer(yes);
    pending.current = save;
    void save.then((ok) => {
      if (pending.current !== save) return;
      pending.current = null;
      setStatus(ok ? 'idle' : 'failed');
      if (!ok) setTicked(!yes);
    });
  }

  return {
    box: shown ? (
      <div className="flex flex-col gap-1">
        <AiConsentBox ticked={ticked} onToggle={toggle} />
        {status === 'failed' ? <ErrorText>{copy.failed}</ErrorText> : null}
      </div>
    ) : null,
    asking: known && !agreed,
    blocked: !known || (shown && !ticked),
    saving: status === 'saving',
    start(open) {
      if (!shown) return open();
      if (!ticked) return;
      const save = pending.current;
      if (!save) return open();
      void save.then((ok) => {
        if (ok) open();
      });
    },
  };
}

// Where a page would show what she can send Robes to read (her receipt address): the box stands
// in its place until her yes is on her account, and her tick saves it. Native twin: AiConsentInline.
export function AiConsentInline() {
  const step = useAiConsentStep();
  if (!step.asking) return null;
  return <div data-testid="ai-consent-inline">{step.box}</div>;
}
