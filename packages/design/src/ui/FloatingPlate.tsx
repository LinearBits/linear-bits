/**
 * Opaque plate behind controls that float over code, tables, or images.
 *
 * Adapted from Supabase `packages/ui/src/components/FloatingPlate` (Apache-2.0).
 */
import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export interface FloatingPlateProps extends HTMLAttributes<HTMLDivElement> {
  readonly rounded?: 'control' | 'full' | undefined;
}

export function FloatingPlate({ rounded = 'control', className, ...props }: FloatingPlateProps) {
  return (
    <div
      data-slot="floating-plate"
      {...props}
      className={cn(
        'inline-flex bg-overlay shadow-floating-panel',
        rounded === 'full' ? 'rounded-full' : 'rounded-[var(--radius)]',
        className,
      )}
    />
  );
}
