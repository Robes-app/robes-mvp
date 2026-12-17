'use client';

import type { PlanEntry } from '@robes/contracts';
import { diary as copy } from '@robes/copy';
import { DAY_SLOTS, weekdayDayMonth, weekdayLong } from '@robes/core/calendar';
import { Heading, Pill, Sheet } from '@robes/ui';
import { timeQuestion, timeWord } from '@/lib/diary';

// The When? drawer (PRD "Time of day on Home", 15 Dec 2026): opened from the time under a look on
// the day, in the LookPicker's style — the date as its title, the question, Morning · Day ·
// Evening with the look's own picked. A tap answers and closes; only this look changes. The
// native twin is mobile/src/features/home/WhenSheet.tsx.
export function WhenSheet({
  entry,
  today,
  onPick,
  onClose,
}: {
  entry: PlanEntry | null;
  today: string;
  onPick: (entry: PlanEntry, slot: PlanEntry['slot']) => void;
  onClose: () => void;
}) {
  const date = entry?.date ?? today;
  const title = copy.drawer.eyebrow(
    date === today ? copy.today : weekdayLong(date),
    weekdayDayMonth(date),
  );
  return (
    <Sheet title={title} open={entry !== null} onOpenChange={(o) => (o ? undefined : onClose())}>
      <Heading level={2} size="md" className="leading-[1.15]">
        {timeQuestion(date, today)}
      </Heading>
      <div className="flex flex-wrap gap-2" data-testid="when-sheet">
        {DAY_SLOTS.map((slot) => (
          <Pill
            key={slot}
            tone="option"
            selected={entry?.slot === slot}
            onClick={() => {
              if (!entry) return;
              if (entry.slot === slot) onClose();
              else onPick(entry, slot);
            }}
            data-testid={`when-${slot}`}
          >
            {timeWord(slot)}
          </Pill>
        ))}
      </div>
    </Sheet>
  );
}
