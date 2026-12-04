import type { ReactNode } from 'react';

// The box she ticks herself, its line ending on Privacy (App Store 5.1.2): the twin's consent and
// her yes to Google Gemini reading her photos. Native twin: AgreeBox in
// mobile/src/features/you/TwinConsent.tsx.
export function AgreeBox({
  agreed,
  label,
  onToggle,
  privacy,
}: {
  agreed: boolean;
  label: string;
  onToggle: (agreed: boolean) => void;
  privacy: ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-ink-muted text-sm">
      <input
        type="checkbox"
        checked={agreed}
        onChange={(e) => onToggle(e.target.checked)}
        className="size-5 flex-none accent-ink"
      />
      <span>
        {label} {privacy}
      </span>
    </label>
  );
}
