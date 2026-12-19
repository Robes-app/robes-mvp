'use client';

import { useApiMutation } from '@robes/api-client/react';
import { type AdminUserRecords, TEST_PUSH_KINDS, type TestPushKind } from '@robes/contracts';
import { admin, notify } from '@robes/copy';
import { Button, useToast } from '@robes/ui';
import { useState } from 'react';
import { when } from '@/components/admin/dates';
import { Chip, Empty, Muted, Panel, Section } from '@/components/admin/user-parts';

const copy = admin.user.testPush;
const HOUR = 60 * 60 * 1000;

// The push as she would see it: the notify copy itself, never a second wording.
const words = (kind: TestPushKind) => {
  const push = notify.push;
  switch (kind) {
    case 'box_look':
      return push.box.look;
    case 'box_capsule':
      return push.box.capsule;
    case 'box_occasions':
      return push.box.occasions;
    case 'box_liberty':
      return push.box.liberty;
    case 'liberty_ready':
      return push.libertyReady;
  }
};

type Test = AdminUserRecords['pushTests'][number];

function status(t: Test, now: number): string {
  if (t.sentAt) return copy.sent(t.devices ?? 0);
  return now - Date.parse(t.createdAt) > HOUR ? copy.expired : copy.waiting;
}

// Admin › a member: send any of the notify pushes to her phones, sent by the notify tick.
export function TestPush({
  userId,
  phones,
  initial,
}: {
  userId: string;
  phones: number;
  initial: Test[];
}) {
  const [tests, setTests] = useState(initial);
  const toast = useToast();
  const send = useApiMutation('admin.users.testPush', {
    onSuccess: (sent, { input }) => {
      setTests((all) => [
        {
          id: sent.id,
          kind: input.kind,
          createdAt: new Date().toISOString(),
          sentAt: null,
          devices: null,
        },
        ...all,
      ]);
      toast({ message: sent.phones === 0 ? copy.noPhone : copy.queued });
    },
    onError: () => toast({ message: copy.failed }),
  });
  const now = Date.now();
  return (
    <Section title={copy.title} note={copy.phones(phones)}>
      <Panel>
        <ul className="divide-y-[0.5px] divide-hairline">
          {TEST_PUSH_KINDS.map((kind) => {
            const w = words(kind);
            return (
              <li key={kind} className="flex items-center gap-3 px-4 py-2.5 font-sans text-sm">
                <div className="flex min-w-0 grow flex-col">
                  <span className="text-xs text-ink-muted">{copy.when[kind]}</span>
                  <span className="font-medium text-ink">{w.title}</span>
                  <Muted>{w.body}</Muted>
                </div>
                <Button
                  aria-label={copy.sendLabel(w.title)}
                  disabled={send.isPending}
                  onClick={() => send.mutate({ params: { id: userId }, input: { kind } })}
                >
                  {copy.send}
                </Button>
              </li>
            );
          })}
        </ul>
      </Panel>
      {tests.length ? (
        <ul className="flex flex-col gap-1.5 font-sans text-sm">
          {tests.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2">
              <Muted>{when(t.createdAt, '')}</Muted>
              <Chip>{t.kind}</Chip>
              <span>{status(t, now)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{copy.empty}</Empty>
      )}
    </Section>
  );
}
