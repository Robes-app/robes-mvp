import { firstRun } from '@robes/copy';

// The onboarding's photographs (canvas "Robes onboarding — prototype", Q3 and Q4), in public/onboarding,
// drawn again by the empty Lookbook and Wardrobe so the two feel like the steps she skipped (Annie,
// 18 Dec 2026). Native twin: mobile/src/components/FirstRunArt.tsx.
const LOOK_PHOTOS = ['look-1', 'look-2', 'look-3'] as const;
// In the order of firstRun.pieces.examples: Jacket, Knit, Jeans, Dress, Boots, Bag.
const PIECE_PHOTOS = [
  'piece-jacket',
  'piece-knit',
  'piece-jeans',
  'piece-dress',
  'piece-boots',
  'piece-bag',
] as const;

// Onboarding's fan, and the smaller one an empty state's card holds.
const FAN_SIZES = {
  step: { height: 220, width: 140, photo: 187, offset: 100 },
  card: { height: 200, width: 124, photo: 166, offset: 88 },
} as const;

// Three saved looks, fanned: the kind of picture a saved look is.
export function LookFan({ size = 'step' }: { size?: keyof typeof FAN_SIZES }) {
  const s = FAN_SIZES[size];
  const fan = [
    `translate(calc(-50% - ${s.offset}px), calc(-50% + 16px)) rotate(-6deg)`,
    `translate(calc(-50% + ${s.offset}px), calc(-50% + 16px)) rotate(6deg)`,
    'translate(-50%, -50%)',
  ];
  return (
    <div aria-hidden className="relative w-full" style={{ height: s.height }}>
      {LOOK_PHOTOS.map((name, i) => (
        // biome-ignore lint/performance/noImgElement: a fixed design photograph
        <img
          key={name}
          src={`/onboarding/${name}.jpg`}
          alt=""
          style={{ transform: fan[i], width: s.width, height: s.photo }}
          className={`absolute top-1/2 left-1/2 rounded-thumb border-4 border-surface-raised bg-surface-sunk object-cover shadow-[0_10px_24px_-10px_rgb(32_32_33/0.4)] ${i === 2 ? 'z-2' : 'z-1'}`}
        />
      ))}
    </div>
  );
}

// The kinds of piece she might start from: a photograph each, its name under it.
export function PieceExamples({ className = 'w-full' }: { className?: string }) {
  return (
    <ul aria-hidden className={`grid grid-cols-3 gap-x-2.5 gap-y-3.5 ${className}`}>
      {firstRun.pieces.examples.map((label, i) => (
        <li key={label} className="flex flex-col gap-1.5">
          {/* biome-ignore lint/performance/noImgElement: a fixed design photograph */}
          <img
            src={`/onboarding/${PIECE_PHOTOS[i]}.jpg`}
            alt=""
            className="aspect-[4/5] w-full rounded-thumb bg-surface-raised object-cover"
          />
          <span className="text-left font-medium font-sans text-[9px] text-accent-warm uppercase tracking-[0.18em]">
            {label}
          </span>
        </li>
      ))}
    </ul>
  );
}
