'use client';

import { firstRun as copy, you } from '@robes/copy';
import { brandMark, type StyleType, styleTypeMax, styleTypesFor } from '@robes/core/style-dna';
import { Icon } from '@robes/icons/web';
import { archetypeImages } from './archetype-images';

export const IDENTITIES = ['woman', 'man', 'non_binary', 'unspecified'] as const;
export type Identity = (typeof IDENTITIES)[number];

const cn = (...parts: Array<string | false | null | undefined>): string =>
  parts.filter(Boolean).join(' ');

// Selected is the warm fill with its edge, never black; unselected is white on a hairline.
const choice = (on: boolean) =>
  cn(
    'border motion-safe:transition-colors motion-safe:duration-[250ms] focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
    on ? 'border-selected-line bg-selected' : 'border-hairline bg-surface-raised',
  );

// 02 Identity (twin: mobile app/onboarding/identity.tsx): one answer, required.
export function IdentityStep({
  value,
  onChange,
}: {
  value: Identity | null;
  onChange: (v: Identity) => void;
}) {
  return (
    <div role="radiogroup" aria-label={copy.identity.title} className="flex flex-col gap-2.5">
      {IDENTITIES.map((id) => {
        const on = value === id;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a radio group of rows; native radios can't take the row styling.
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(id)}
            className={cn(
              'flex min-h-14 items-center justify-between rounded-soft px-4 py-4 text-left',
              choice(on),
            )}
          >
            <span className="font-display text-ink text-lg">{you.model.presenceOptions[id]}</span>
            <span
              aria-hidden
              className={cn(
                'flex size-[18px] items-center justify-center rounded-full border text-[9px] text-ink',
                on ? 'border-selected-line bg-selected' : 'border-border-control',
              )}
            >
              {on ? <Icon name="check" size={10} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// 03 Styles (twin: mobile features/onboarding/Steps.tsx StylesStep): her wearer's eight, each a
// card of its photographs (three for hers, four for his), its name, its line and the heart. Also
// You › Style DNA › Style type's drawer. A tap past her cap does nothing (`onCapHit`).
export function StylesStep({
  identity,
  value,
  onToggle,
  onCapHit,
  tuck = true,
}: {
  // Onboarding tucks the helper line under its title; a sheet shows it as its first line.
  tuck?: boolean;
  identity: Identity | null;
  value: readonly StyleType[];
  onToggle: (t: StyleType) => void;
  onCapHit?: (t: StyleType) => void;
}) {
  const max = styleTypeMax(identity);
  const capped = max < styleTypesFor(identity).length;
  return (
    <div className="flex flex-col gap-2.5">
      {capped ? (
        <p className={cn('font-sans text-ink-muted text-xs leading-[1.4]', tuck && '-mt-3')}>
          {copy.styles.pick(value.length)}
        </p>
      ) : null}
      <ul className="flex flex-col gap-2.5">
        {styleTypesFor(identity).map((type) => {
          const on = value.includes(type);
          const images = archetypeImages(type, identity);
          const line = copy.styles.line[type];
          return (
            <li key={type}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={copy.styles.love(type)}
                onClick={() => (!on && value.length >= max ? onCapHit?.(type) : onToggle(type))}
                className={cn('flex w-full flex-col rounded-card p-[5px] text-left', choice(on))}
              >
                <span
                  className={cn(
                    'grid h-[164px] gap-[3px] overflow-hidden rounded-[10px]',
                    images.length === 3 ? 'grid-cols-3' : 'grid-cols-4',
                  )}
                >
                  {images.map(({ key, src }) => (
                    // biome-ignore lint/performance/noImgElement: small bundled stills, no optimiser needed
                    <img
                      key={key}
                      src={src}
                      alt=""
                      loading="lazy"
                      className="size-full bg-surface-sunk object-cover object-[50%_20%]"
                    />
                  ))}
                </span>
                <span className="flex min-h-9 items-center justify-between gap-3 px-1.5 pt-2 pb-1">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-display text-ink text-xl leading-6">{type}</span>
                    {line ? (
                      <span className="font-display text-[15px] text-ink-muted italic leading-[19px]">
                        {line}
                      </span>
                    ) : null}
                  </span>
                  <Icon
                    name="heart"
                    size={18}
                    filled={on}
                    className="shrink-0 text-accent-inspire"
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// 04 Brands (twin: mobile app/onboarding/brands.tsx): each house set as its own wordmark. `add`
// leads the wall with a dashed tile for a house that isn't on it (You › Style DNA › Brands).
export function BrandsStep({
  wall,
  value,
  onToggle,
  add,
}: {
  wall: readonly string[];
  value: readonly string[];
  onToggle: (b: string) => void;
  add?: { label: string; onClick: () => void };
}) {
  return (
    <ul className="grid grid-cols-3 gap-1.5">
      {add ? (
        <li>
          <button
            type="button"
            onClick={add.onClick}
            className="flex h-[66px] w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-input border border-selected-line border-dashed bg-surface px-1.5 text-ink focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <Icon name="plus" size={14} />
            <span className="max-w-full truncate font-sans text-[11px]">{add.label}</span>
          </button>
        </li>
      ) : null}
      {wall.map((name) => {
        const on = value.includes(name);
        const m = brandMark(name);
        return (
          <li key={name}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={m.lines ? name : undefined}
              onClick={() => onToggle(name)}
              className={cn(
                'flex h-[66px] w-full items-center justify-center overflow-hidden rounded-input px-1.5 text-center text-ink',
                choice(on),
              )}
            >
              <span
                className={cn(
                  'whitespace-nowrap',
                  m.lines ? 'leading-[1.15]' : 'leading-none',
                  m.face === 'serif' ? 'font-display' : 'font-sans',
                  m.upper && 'uppercase',
                  m.italic && 'italic',
                )}
                style={{
                  fontSize: m.size,
                  fontWeight: m.weight,
                  letterSpacing: `${m.tracking}em`,
                }}
              >
                {m.lines
                  ? m.lines.map((line, i) => (
                      <span key={line} className="block">
                        {i > 0 ? ' ' : ''}
                        {line}
                      </span>
                    ))
                  : name}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
