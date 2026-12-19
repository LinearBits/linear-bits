import type { CSSProperties } from 'react';

import { cx } from './cx';

export type SkeletonVariant = 'rounded' | 'circle' | 'pill';

/**
 * Tokenized loading placeholder with a theme-aware shimmer sweep (see
 * `.design-skeleton` in theme.css; the sweep is disabled under
 * prefers-reduced-motion). Mirror the real content's shape with width/height
 * utilities so content swaps in without layout shift.
 */
export function Skeleton({
  variant = 'rounded',
  ariaLabel,
  className,
  style,
}: {
  readonly variant?: SkeletonVariant;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly style?: CSSProperties;
}) {
  return (
    <span
      {...(ariaLabel
        ? { role: 'status', 'aria-label': ariaLabel, 'aria-busy': 'true' as const }
        : { 'aria-hidden': 'true' as const })}
      className={cx(
        'design-skeleton block rounded-[calc(var(--radius)-2px)] bg-surface-200',
        variant === 'circle' && 'rounded-full',
        variant === 'pill' && 'rounded-full',
        className,
      )}
      style={style}
    />
  );
}

/** A stack of text-line skeletons; the last line is shortened like real prose. */
export function SkeletonText({
  lines = 3,
  className,
}: {
  readonly lines?: number;
  readonly className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx('design-skeleton-text flex flex-col gap-1.5', className)}
    >
      {Array.from({ length: Math.max(1, lines) }, (_, i) => (
        <Skeleton
          key={i}
          className="h-[0.7em]"
          {...(i === lines - 1 ? { style: { width: '60%' } } : {})}
        />
      ))}
    </span>
  );
}

/** Supabase `ShimmeringLoader` single-bar loading placeholder. */
export function ShimmeringLoader({
  className,
  delayIndex = 0,
  animationDelay,
}: {
  readonly className?: string | undefined;
  readonly delayIndex?: number | undefined;
  readonly animationDelay?: number | undefined;
}) {
  const delayMs = animationDelay ?? delayIndex * 150;
  return (
    <div
      aria-hidden="true"
      data-slot="shimmering-loader"
      className={cx('design-skeleton h-5 w-full rounded bg-surface-200', className)}
      style={delayMs > 0 ? { animationDelay: `${delayMs}ms` } : undefined}
    />
  );
}

/** Supabase `GenericSkeletonLoader` three-bar staggered block loader. */
export function GenericSkeletonLoader({ className }: { readonly className?: string | undefined }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      aria-busy="true"
      data-slot="generic-skeleton-loader"
      className={cx('flex w-full flex-col gap-2', className)}
    >
      <ShimmeringLoader className="h-4 w-full" delayIndex={0} />
      <ShimmeringLoader className="h-4 w-3/4" delayIndex={1} />
      <ShimmeringLoader className="h-4 w-1/2" delayIndex={2} />
    </div>
  );
}
