import type { PlanEntry } from '@robes/contracts';
import { diary as copy } from '@robes/copy';
import { DAY_SLOTS, weekdayDayMonth, weekdayLong } from '@robes/core/calendar';
import { Heading, Pill, Sheet } from '@robes/ui-native';
import { View } from 'react-native';
import { timeQuestion, timeWord } from './diary';

// The When? drawer (PRD "Time of day on Home", 15 Dec 2026): opened from the time under a look on
// the day, in the LookPicker's style — the date as its title, the question, Morning · Day ·
// Evening with the look's own picked. A tap answers and closes; only this look changes. A short
// ask, so the shared Sheet (DetentSheet is for the long ones). The web twin is
// app/src/components/home/when-sheet.tsx.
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
    <Sheet open={entry !== null} onClose={onClose} title={title} testID="when-sheet">
      <Heading size="md" className="mb-4" style={{ lineHeight: 27.6 }}>
        {timeQuestion(date, today)}
      </Heading>
      <View className="flex-row flex-wrap gap-2">
        {DAY_SLOTS.map((slot) => (
          <Pill
            key={slot}
            tone="option"
            selected={entry?.slot === slot}
            onPress={() => {
              if (!entry) return;
              if (entry.slot === slot) onClose();
              else onPick(entry, slot);
            }}
            testID={`when-${slot}`}
          >
            {timeWord(slot)}
          </Pill>
        ))}
      </View>
    </Sheet>
  );
}
