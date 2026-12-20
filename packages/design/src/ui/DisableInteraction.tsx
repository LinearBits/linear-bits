/**
 * Dims a region and swallows its clicks and key presses while work is in flight.
 * Focus stays where it was, unlike `inert` or disabling each control.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/DisableInteraction.tsx` (Apache-2.0).
 */
import type { HTMLAttributes, SyntheticEvent } from 'react';
import { cn } from './cn';

export interface DisableInteractionProps extends HTMLAttributes<HTMLDivElement> {
  readonly disabled?: boolean | undefined;
}

function swallow(event: SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function DisableInteraction({
  disabled = false,
  className,
  ...props
}: DisableInteractionProps) {
  return (
    <div
      {...props}
      aria-busy={disabled || undefined}
      {...(disabled
        ? {
            onClickCapture: swallow,
            onKeyDownCapture: (event) => {
              if (event.key === 'Enter' || event.key === ' ') swallow(event);
            },
          }
        : {})}
      className={cn(
        'transition-opacity motion-reduce:transition-none',
        disabled && 'pointer-events-none select-none opacity-60',
        className,
      )}
    />
  );
}
