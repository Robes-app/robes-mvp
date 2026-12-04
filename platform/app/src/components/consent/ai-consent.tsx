'use client';

import { queryKeys, useApi } from '@robes/api-client/react';
import { consent as copy, ui } from '@robes/copy';
import { Button, Drawer, ErrorText } from '@robes/ui';
import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { type ReactNode, useRef, useState } from 'react';
import { useAnalytics } from '@/components/analytics-provider';
import { AgreeBox } from './agree-box';

// Her yes to Google Gemini reading her photos, receipts and sizes (`ai_processing`; App Store
// 5.1.2(i), 4 Dec 2026). It is read fresh from the server, which refuses a photo without it, and
// saved through the analytics provider so You › Your data shows it at once.
// Native twin: mobile/src/features/consent/AiConsent.tsx.
export function useAiConsent(): {
  known: boolean;
  agreed: boolean;
  agree: () => Promise<boolean>;
} {
  const queryClient = useQueryClient();
  const { updateConsents } = useAnalytics();
  const { data } = useApi('me.consents.get');
  return {
    known: data !== undefined,
    agreed: data?.ai_processing === true,
    async agree() {
      const ok = await updateConsents({ ai_processing: true });
      if (ok) await queryClient.invalidateQueries({ queryKey: queryKeys.call('me.consents.get') });
      return ok;
    },
  };
}

// The box with its line, ending on Privacy.
export function AiConsentBox({
  ticked,
  onToggle,
}: {
  ticked: boolean;
  onToggle: (ticked: boolean) => void;
}) {
  return (
    <AgreeBox
      agreed={ticked}
      label={copy.aiAgree}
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
// once the yes is saved. Render `ask` beside the door.
export function useAiConsentGate(): { gate: (open: () => void) => void; ask: ReactNode } {
  const { agreed, agree } = useAiConsent();
  const [asking, setAsking] = useState(false);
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
    const open = pending.current;
    close();
    open?.();
  }

  return {
    gate(open) {
      if (agreed) return open();
      pending.current = open;
      setAsking(true);
    },
    ask: (
      <Drawer
        open={asking}
        title={copy.aiAskTitle}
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
          <AiConsentBox ticked={ticked} onToggle={setTicked} />
          {status === 'failed' ? <ErrorText>{copy.failed}</ErrorText> : null}
        </div>
      </Drawer>
    ),
  };
}

// An onboarding photo step (design "Gemini consent — onboarding uploads", 4 Dec): the box sits
// above the step's one action until her yes is on her account, and the action waits for the tick.
// The first photo step she reaches asks; once she has said yes, the next shows no box at all.
export function useAiConsentStep(): {
  box: ReactNode;
  blocked: boolean;
  saving: boolean;
  start: (open: () => void) => void;
} {
  const { known, agreed, agree } = useAiConsent();
  const [ticked, setTicked] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const asking = known && !agreed;
  return {
    box: asking ? (
      <div className="flex flex-col gap-1">
        <AiConsentBox ticked={ticked} onToggle={setTicked} />
        {status === 'failed' ? <ErrorText>{copy.failed}</ErrorText> : null}
      </div>
    ) : null,
    blocked: !known || (asking && !ticked),
    saving: status === 'saving',
    start(open) {
      if (!asking) return open();
      if (!ticked) return;
      setStatus('saving');
      void agree().then((ok) => {
        setStatus(ok ? 'idle' : 'failed');
        if (ok) open();
      });
    },
  };
}

// Where a page would show what she can send Robes to read (her receipt address): the box and
// Agree stand in its place until her yes is on her account. Native twin: AiConsentInline.
export function AiConsentInline() {
  const step = useAiConsentStep();
  if (!step.box) return null;
  return (
    <div className="flex flex-col gap-3" data-testid="ai-consent-inline">
      {step.box}
      <Button
        variant="outline"
        className="self-start"
        disabled={step.blocked}
        loading={step.saving}
        onClick={() => step.start(() => undefined)}
        data-testid="ai-consent-inline-agree"
      >
        {copy.aiAskGo}
      </Button>
    </div>
  );
}
