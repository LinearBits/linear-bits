/**
 * AnimatedCounter — tweens a number from its previous value to the new one
 * with `requestAnimationFrame` and an ease-out-cubic curve. The moving digits
 * are `aria-hidden`; assistive tech only ever reads the final value from a
 * visually hidden twin, so screen readers never hear intermediate numbers.
 * Under `prefers-reduced-motion: reduce` (or `durationMs <= 0`) it jumps.
 *
 * Adapted from Supabase packages/ui/src/components/AnimatedCounter/AnimatedCounter.tsx (Apache-2.0).
 */
import { forwardRef, useEffect, useMemo, useRef, useState, type HTMLAttributes } from 'react';
import { cn } from './cn';
import { prefersReducedMotion } from './reducedMotion';

export type AnimatedCounterFormat = Intl.NumberFormatOptions | ((value: number) => string);

export interface AnimatedCounterProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** The value to show; changes tween from the currently displayed value. */
  readonly value: number;
  /** Tween length in ms. Defaults to 600. */
  readonly durationMs?: number | undefined;
  /** `Intl.NumberFormat` options or a formatter function. */
  readonly format?: AnimatedCounterFormat | undefined;
  /** Locale for the default / options formatter. */
  readonly locale?: string | undefined;
  /** When set, the first render tweens from this value instead of showing `value` at once. */
  readonly initialValue?: number | undefined;
}

/** Linear interpolation between two numbers; `progress` is clamped to [0, 1]. */
export function interpolateCounter(from: number, to: number, progress: number): number {
  if (!Number.isFinite(progress) || progress <= 0) return from;
  if (progress >= 1) return to;
  return from + (to - from) * progress;
}

/** Ease-out cubic: fast start, gentle landing. */
export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

function decimalsOf(n: number): number {
  if (!Number.isFinite(n) || Number.isInteger(n)) return 0;
  const text = String(n);
  const dot = text.indexOf('.');
  return dot === -1 ? 0 : Math.min(20, text.length - dot - 1);
}

export const AnimatedCounter = forwardRef<HTMLSpanElement, AnimatedCounterProps>(
  function AnimatedCounter(
    { value, durationMs = 600, format, locale, initialValue, className, ...rest },
    ref,
  ) {
    const [display, setDisplay] = useState(initialValue ?? value);
    const displayRef = useRef(display);
    displayRef.current = display;

    const formatValue = useMemo(() => {
      if (typeof format === 'function') return format;
      const options: Intl.NumberFormatOptions = format ?? {
        maximumFractionDigits: decimalsOf(value),
      };
      const nf = new Intl.NumberFormat(locale, options);
      return (n: number) => nf.format(n);
    }, [format, locale, value]);

    useEffect(() => {
      const from = displayRef.current;
      if (from === value) return undefined;
      const canAnimate =
        durationMs > 0 &&
        !prefersReducedMotion() &&
        typeof window !== 'undefined' &&
        typeof window.requestAnimationFrame === 'function';
      if (!canAnimate) {
        setDisplay(value);
        return undefined;
      }
      let frame = 0;
      let start: number | null = null;
      const step = (now: number) => {
        if (start === null) start = now;
        const progress = Math.min(1, (now - start) / durationMs);
        setDisplay(interpolateCounter(from, value, easeOutCubic(progress)));
        if (progress < 1) frame = window.requestAnimationFrame(step);
      };
      frame = window.requestAnimationFrame(step);
      return () => window.cancelAnimationFrame(frame);
    }, [value, durationMs]);

    return (
      <span
        ref={ref}
        {...rest}
        data-animating={display !== value || undefined}
        className={cn('animated-counter relative inline-block tabular-nums', className)}
      >
        <span aria-hidden="true">{formatValue(display)}</span>
        <span className="sr-only">{formatValue(value)}</span>
      </span>
    );
  },
);
AnimatedCounter.displayName = 'AnimatedCounter';
