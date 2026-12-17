import { consent as copy } from '@robes/copy';
import { Button, ErrorText, Sheet } from '@robes/ui-native';
import * as WebBrowser from 'expo-web-browser';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { AgreeBox } from '@/features/you/TwinConsent';
import { LEGAL_URLS } from '@/lib/config';
import { useConsents } from '@/lib/consents';

// Her yes to Google Gemini reading her photos, receipts and sizes (`ai_processing`; App Store
// 5.1.2(i), 4 Dec 2026). The server refuses a photo from this build without it.
// Web twin: app/src/components/consent/ai-consent.tsx.
export function useAiConsent(): {
  known: boolean;
  settled: boolean;
  agreed: boolean;
  agree: () => Promise<boolean>;
  answer: (yes: boolean) => Promise<boolean>;
} {
  const { consents, readFailed, confirm } = useConsents();
  return {
    known: consents !== undefined,
    settled: consents !== undefined || readFailed,
    agreed: consents?.ai_processing === true,
    agree: () => confirm({ ai_processing: true }),
    answer: (yes) => confirm({ ai_processing: yes }),
  };
}

// The box with its line, ending on Privacy.
export function AiConsentBox({
  ticked,
  onToggle,
  label = copy.aiAgree,
}: {
  ticked: boolean;
  onToggle: () => void;
  label?: string;
}) {
  return (
    <AgreeBox
      agreed={ticked}
      label={label}
      onToggle={onToggle}
      onPrivacy={() => void WebBrowser.openBrowserAsync(LEGAL_URLS.privacy)}
    />
  );
}

// An onboarding photo step (design "Gemini consent — onboarding uploads", 4 Dec): the box sits
// above the step's one action until her yes is on her account, and the action waits for the tick.
// Her tick is her answer and is saved the moment she gives it, whether she goes on or skips
// (Annie, 15 Dec 2026: a tick then Skip was lost); the box stays, ticked, on the step she ticked it
// on, and untick there takes it back. Once she has said yes, the next step shows no box at all.
// `asking` is true until her yes is on her account.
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

  function toggle() {
    const yes = !ticked;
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
      <View className="gap-1" testID="ai-consent-step">
        <AiConsentBox ticked={ticked} onToggle={toggle} />
        {status === 'failed' ? <ErrorText>{copy.failed}</ErrorText> : null}
      </View>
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

// Where her receipts forwarding address stands (Receipts, You › Receipts): a receipt forwarded
// before her yes is dropped unread, so until it is on her account the box stands in the address's
// place, and her tick saves it. Web twin: app/src/components/consent/ai-consent.tsx.
export function AiConsentInline({ children }: { children: ReactNode }) {
  const { known, agreed } = useAiConsent();
  const step = useAiConsentStep();
  if (!known) return null;
  if (agreed) return <>{children}</>;
  return <View testID="ai-consent-inline">{step.box}</View>;
}

// A photo door outside onboarding: `gate(open)` opens the door at once once her yes is on her
// account; before it, the one Agree step comes first (the box, then Agree) on a sheet, and the
// door opens once the yes is saved and the sheet has gone (iOS presents nothing over a sheet still
// on screen). Render `ask` beside the door, never inside another sheet. A screen with a sheet of
// its own up (the look's dock, useDockYield) counts `asking` among what it wants to present and
// renders `askWhen(dockYield.gate)`, so the Agree sheet waits until its own sheet has gone. A tap
// before her answer has loaded waits for it, so a yes already on her account never shows the ask.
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
  askWhen: (clear: (asking: boolean) => boolean) => ReactNode;
} {
  const { settled, agreed, agree } = useAiConsent();
  const refused = settled && !agreed;
  const no = useRef(refused);
  no.current = refused;
  const [asking, setAsking] = useState(false);
  const [door, setDoor] = useState<AiDoor>('photo');
  const [ticked, setTicked] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'failed'>('idle');
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const go = useRef(false);

  useEffect(() => {
    if (!waiting || !settled) return;
    setWaiting(null);
    if (agreed) return waiting();
    pending.current = waiting;
    go.current = false;
    setAsking(true);
  }, [waiting, settled, agreed]);

  const close = () => {
    setAsking(false);
    setTicked(false);
    setStatus('idle');
  };

  async function confirm() {
    setStatus('saving');
    if (!(await agree())) return setStatus('failed');
    no.current = false;
    go.current = true;
    close();
  }

  const sheet = (open: boolean) => (
    <Sheet
      open={open}
      onClose={close}
      onClosed={() => {
        const next = go.current ? pending.current : null;
        pending.current = null;
        go.current = false;
        next?.();
      }}
      title={door === 'look' ? copy.aiAskLookTitle : copy.aiAskTitle}
      closeButton
      testID="ai-consent"
    >
      <View className="gap-4 pb-2">
        <AiConsentBox
          ticked={ticked}
          onToggle={() => setTicked((t) => !t)}
          {...(door === 'look' ? { label: copy.aiAgreeLook } : {})}
        />
        {status === 'failed' ? <ErrorText>{copy.failed}</ErrorText> : null}
        <Button
          variant="primary"
          disabled={!ticked}
          loading={status === 'saving'}
          onPress={() => void confirm()}
          testID="ai-consent-agree"
        >
          {copy.aiAskGo}
        </Button>
      </View>
    </Sheet>
  );

  return {
    gate(open, at = 'photo') {
      if (agreed) return open();
      setDoor(at);
      if (!settled) return setWaiting(() => open);
      pending.current = open;
      go.current = false;
      setAsking(true);
    },
    ask: sheet(asking),
    agreed,
    refused,
    mayDraw: () => !no.current,
    asking,
    askWhen: (clear) => sheet(clear(asking)),
  };
}
