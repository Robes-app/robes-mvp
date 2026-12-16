'use client';

import { Icon } from '@robes/icons/web';
import Link from 'next/link';

const focus =
  'focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-focus-ring';

// The 44pt + circle beside a switcher (beta parity canvas), a link or a button: white on the fine
// rule-mid edge in a picker, the ink disc on a tab root (`filled`; Annie, 16 Dec 2026). The native
// twins are ui-native IconButton `framed` and `filled`.
export function AddCircle(
  props: { label: string; filled?: boolean } & (
    | { href: string }
    | { onClick: () => void; expanded: boolean }
  ),
) {
  const face = props.filled
    ? 'bg-ink text-bg shadow-disc hover:opacity-88'
    : 'border border-rule-mid bg-surface-raised text-ink hover:border-border-control';
  const className = `inline-flex size-11 shrink-0 items-center justify-center rounded-pill ${face} ${focus}`;
  if ('href' in props) {
    return (
      <Link href={props.href} aria-label={props.label} title={props.label} className={className}>
        <Icon name="plus" size={18} />
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-label={props.label}
      aria-expanded={props.expanded}
      title={props.label}
      className={className}
    >
      <Icon name="plus" size={18} />
    </button>
  );
}
