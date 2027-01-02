/**
 * Joins related buttons into one control with shared inner borders.
 *
 * Adapted from Supabase `packages/ui/src/components/shadcn/ui/button-group.tsx` (Apache-2.0).
 */
import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export interface ButtonGroupProps extends HTMLAttributes<HTMLDivElement> {
  readonly 'aria-label': string;
}

export function ButtonGroup({ className, ...props }: ButtonGroupProps) {
  return (
    <div
      role="group"
      data-slot="button-group"
      {...props}
      className={cn(
        'raised-control-group isolate inline-flex max-w-full items-stretch [&>*]:relative [&>*]:hover:z-[1] [&>*]:focus-visible:z-10 [&>*:not(:first-child)]:-ms-px [&>*:not(:first-child)]:rounded-s-none! [&>*:not(:last-child)]:rounded-e-none!',
        className,
      )}
    />
  );
}
