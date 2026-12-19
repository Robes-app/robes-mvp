import type { ReactElement, ReactNode } from 'react';
import { cn } from './cn';
import { Heading, Text } from './text';

export interface EmptyStateProps {
  title: ReactNode;
  body?: ReactNode;
  // One door: a single element, typically a Button (brand-and-design.md §5 Empty states).
  action?: ReactElement;
  icon?: ReactNode;
  // A picture in place of the icon, on the warm selected card: the empty Lookbook and Wardrobe
  // draw the onboarding's photographs (Annie, 18 Dec 2026).
  art?: ReactNode;
  className?: string;
}

export function EmptyState({ title, body, action, icon, art, className }: EmptyStateProps) {
  return (
    <section
      className={cn(
        'flex flex-col items-center rounded-soft border border-dashed text-center',
        art
          ? 'gap-5 border-selected-line bg-selected px-6 pt-7 pb-8'
          : 'gap-4 border-border-control px-6 py-12',
        className,
      )}
    >
      {art ?? (icon ? <div className="text-ink-faint">{icon}</div> : null)}
      {art ? (
        <div className="flex flex-col items-center gap-2">
          <Heading level={2} size="md">
            {title}
          </Heading>
          {body ? (
            <Text tone="muted" className="max-w-sm">
              {body}
            </Text>
          ) : null}
        </div>
      ) : (
        <>
          <Heading level={2} size="md">
            {title}
          </Heading>
          {body ? (
            <Text tone="muted" className="max-w-sm">
              {body}
            </Text>
          ) : null}
        </>
      )}
      {action ? <div className={art ? undefined : 'pt-2'}>{action}</div> : null}
    </section>
  );
}
