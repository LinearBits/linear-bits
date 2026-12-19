/**
 * SparkBar — a thin horizontal usage bar ("4.2 / 8 GB") with an optional label
 * and value label, exposed to assistive tech as a `meter`. The fill tone is
 * either explicit (`tone`) or derived from `warnAt` / `badAt` fractions of `max`.
 * Out-of-range values are clamped for display; the raw value is kept in the
 * accessible value text when no `valueLabel` is given.
 *
 * Adapted from Supabase apps/studio/components/ui/SparkBar.tsx (Apache-2.0).
 */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';
import { TONE_BAR, type UiTone } from './tone';

export type SparkBarLabelPosition = 'top' | 'bottom' | 'inline';

export interface SparkBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  readonly value: number;
  /** Upper bound; values <= 0 are treated as 1 to avoid division by zero. Default 100. */
  readonly max?: number | undefined;
  readonly label?: ReactNode;
  /** Visible value text, e.g. "4.2 / 8 GB". Also used as `aria-valuetext` when a string. */
  readonly valueLabel?: ReactNode;
  readonly labelPosition?: SparkBarLabelPosition | undefined;
  /** Explicit tone; overrides the automatic threshold tone. */
  readonly tone?: UiTone | undefined;
  /** Fraction of `max` (0–1) at which the automatic tone becomes `warn`. Default 0.75. */
  readonly warnAt?: number | undefined;
  /** Fraction of `max` (0–1) at which the automatic tone becomes `bad`. Default 0.9. */
  readonly badAt?: number | undefined;
  /** Accessible name when `label` is not plain text. */
  readonly ariaLabel?: string | undefined;
  readonly barClassName?: string | undefined;
}

/** Clamps `value` into `[0, max]`, treating non-finite input as 0. */
export function clampSparkValue(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), max);
}

/** Resolves the automatic tone for a fraction (0–1) given warn/bad thresholds. */
export function sparkBarTone(fraction: number, warnAt = 0.75, badAt = 0.9): UiTone {
  if (fraction >= badAt) return 'bad';
  if (fraction >= warnAt) return 'warn';
  return 'accent';
}

export const SparkBar = forwardRef<HTMLDivElement, SparkBarProps>(function SparkBar(
  {
    value,
    max = 100,
    label,
    valueLabel,
    labelPosition = 'top',
    tone,
    warnAt = 0.75,
    badAt = 0.9,
    ariaLabel,
    barClassName,
    className,
    ...props
  },
  ref,
) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const clamped = clampSparkValue(value, safeMax);
  const fraction = clamped / safeMax;
  const resolvedTone = tone ?? sparkBarTone(fraction, warnAt, badAt);
  const percent = Math.round(fraction * 1000) / 10;
  const valueText =
    typeof valueLabel === 'string' || typeof valueLabel === 'number'
      ? String(valueLabel)
      : `${percent}%`;
  const accessibleName = ariaLabel ?? (typeof label === 'string' ? label : undefined);

  const labels =
    label !== undefined || valueLabel !== undefined ? (
      <div
        className={cn(
          'flex min-w-0 items-baseline justify-between gap-4 text-xs',
          labelPosition === 'inline' && 'shrink-0 gap-2',
        )}
      >
        {label !== undefined ? (
          <span className="min-w-0 truncate text-ink2" data-slot="spark-bar-label">
            {label}
          </span>
        ) : null}
        {valueLabel !== undefined ? (
          <span className="shrink-0 tabular-nums text-ink3" data-slot="spark-bar-value">
            {valueLabel}
          </span>
        ) : null}
      </div>
    ) : null;

  const track = (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={clamped}
      aria-valuetext={valueText}
      {...(accessibleName ? { 'aria-label': accessibleName } : {})}
      data-tone={resolvedTone}
      className={cn(
        'relative h-1.5 min-w-0 overflow-hidden rounded-full bg-surface-200',
        labelPosition === 'inline' ? 'flex-1' : 'w-full shrink-0',
      )}
    >
      <div
        data-slot="spark-bar-fill"
        className={cn(
          'absolute inset-y-0 start-0 rounded-full motion-safe:transition-[width] motion-safe:duration-300',
          barClassName,
        )}
        style={{ width: `${percent}%`, backgroundColor: TONE_BAR[resolvedTone] }}
      />
    </div>
  );

  return (
    <div
      ref={ref}
      data-slot="spark-bar"
      data-label-position={labelPosition}
      className={cn(
        'flex w-full min-w-0',
        labelPosition === 'inline' ? 'flex-row items-center gap-3' : 'flex-col gap-1.5',
        className,
      )}
      {...props}
    >
      {labelPosition === 'bottom' ? (
        <>
          {track}
          {labels}
        </>
      ) : (
        <>
          {labels}
          {track}
        </>
      )}
    </div>
  );
});
