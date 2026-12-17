import { Icon } from '@robes/icons/web';

// A sheet's one-answer row (Gender, Age, Investment level, Country): the answer in the serif with lining
// figures so amounts align, its line beneath, an 18px radio at the right; selected is the warm fill.
// Native twin: mobile/src/features/you/Option.tsx.
export function Option({
  name,
  desc,
  on,
  onClick,
}: {
  name: string;
  desc: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      {...{ role: 'radio' as const, 'aria-checked': on }}
      onClick={onClick}
      className={`flex min-h-14 w-full items-center justify-between gap-4 rounded-crisp border px-4 py-3 text-left focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring ${on ? 'border-selected-line bg-selected' : 'border-hairline hover:border-ink'}`}
    >
      <span className="flex flex-col gap-0.5">
        <span className="font-display text-[17px] text-ink [font-variant-numeric:lining-nums]">
          {name}
        </span>
        {desc ? <span className="font-sans text-[11px] text-ink-muted">{desc}</span> : null}
      </span>
      <span
        aria-hidden
        className={`flex size-[18px] shrink-0 items-center justify-center rounded-full border ${on ? 'border-selected-line bg-surface-raised text-ink' : 'border-border-control'}`}
      >
        {on ? <Icon name="check" size={12} /> : null}
      </span>
    </button>
  );
}
