'use client';

import { useApi, useApiClient } from '@robes/api-client/react';
import type { DiaryDay, PlanEntry } from '@robes/contracts';
import { diary as copy, wardrobe } from '@robes/copy';
import { useToast } from '@robes/ui';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LookPicker } from '@/app/(app)/plan/look-picker';
import { LookCapture } from '@/components/capture/look-capture';
import { useAiConsentGate } from '@/components/consent/ai-consent';
import { type DayOrigin, setDayOrigin } from '@/lib/day-origin';
import { dayWordOf, type PickerMode } from '@/lib/diary';
import { errorCopy } from '@/lib/error-copy';
import { DaySlot } from './day-slot';
import { ModelPicker } from './model-picker';
import { WhenSheet } from './when-sheet';

// A day and every way into and onto its looks (Felix 3a · 3k; design "Diary & Day", 14 Nov): the
// day's slot with the camera, the model picker and the look drawer behind its discs. Home's
// selected day and the Diary's day page are this one card, so a flow changed here changes on
// both. The native twin is mobile/src/features/home/DayCard.tsx.
export function DayCard({
  day,
  today,
  origin,
  justSaved = null,
  forget,
  refresh,
}: {
  day: DiaryDay;
  today: string;
  // The screen this day is on: a look made for the day comes back to it.
  origin: DayOrigin;
  // The look just saved from its draft: its page says so for the visit.
  justSaved?: string | null;
  // Takes a look off the day in the caller's cache at once; the server read follows.
  forget: (entryId: string) => void;
  refresh: () => void;
}) {
  const api = useApiClient();
  const toast = useToast();
  const router = useRouter();
  // The model her looks stand on: the photograph on the day's last page, and the picker's ticks.
  const model = useApi('me.model.get');
  const [choosing, setChoosing] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const consent = useAiConsentGate();
  const [drawer, setDrawer] = useState<PickerMode | null>(null);
  // The look whose time she is choosing, and the one the card follows to its new place.
  const [timing, setTiming] = useState<PlanEntry | null>(null);
  const [follow, setFollow] = useState<{ date: string; id: string } | null>(null);
  useEffect(() => setDayOrigin(origin), [origin]);
  const date = day.date;
  const past = date < today;

  // × on a look: a planned look is unpinned, a worn one has its wear taken back; both undo.
  const remove = (entry: PlanEntry) => {
    forget(entry.id);
    const call = entry.worn
      ? api.call('looks.unwear', { params: { id: entry.look.id, date } })
      : api.call('plan.unpin', { params: { id: entry.id } });
    void call
      .then(() =>
        toast({
          message: copy.slot.removed,
          action: {
            label: wardrobe.undo,
            onAction: () =>
              void (
                entry.worn
                  ? api.call('looks.wear', {
                      params: { id: entry.look.id },
                      input: { wornOn: date },
                    })
                  : api.call('plan.restore', { params: { id: entry.id } })
              )
                .then(refresh)
                .catch((err) => toast({ message: errorCopy(err) })),
          },
        }),
      )
      .catch((err) => toast({ message: errorCopy(err) }))
      .finally(refresh);
  };

  // When? answered: only this look's time changes; the card follows it to its place in the day.
  const retime = (entry: PlanEntry, slot: PlanEntry['slot']) => {
    setTiming(null);
    void api
      .call('plan.update', { params: { id: entry.id }, input: { slot } })
      .then(() => setFollow({ date, id: entry.id }))
      .catch((err) => toast({ message: errorCopy(err) }))
      .finally(refresh);
  };

  return (
    <>
      <DaySlot
        // Another day starts on its first page.
        follow={follow?.date === date ? follow.id : null}
        day={day}
        today={today}
        dayWord={dayWordOf(date, today)}
        justSaved={justSaved}
        model={model.data}
        actions={{
          // Capture opens the camera over the day (Capture PRD 1c): Use photo makes its draft. Her
          // yes to Gemini comes first, before her first photo (App Store 5.1.2(i)).
          onCapture: () => consent.gate(() => setCapturing(true)),
          // Create opens the Draft look drawer for the day (Felix 3a, D22): today and ahead only.
          onDescribe: past ? null : () => router.push(`/looks/draft/new?day=${date}`),
          onPick: () => setDrawer('add'),
          onSwap: () => setDrawer('change'),
          onRemove: remove,
          onTime: setTiming,
          onModel: () => setChoosing(true),
        }}
      />
      <LookCapture open={capturing} day={date} onClose={() => setCapturing(false)} />
      {consent.ask}
      <ModelPicker open={choosing} model={model.data} onClose={() => setChoosing(false)} />
      <WhenSheet entry={timing} today={today} onPick={retime} onClose={() => setTiming(null)} />
      <LookPicker
        date={drawer ? date : null}
        today={today}
        mode={drawer ?? 'add'}
        onClose={() => setDrawer(null)}
        onChanged={refresh}
      />
    </>
  );
}
