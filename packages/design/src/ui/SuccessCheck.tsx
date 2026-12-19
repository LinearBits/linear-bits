/**
 * SuccessCheck — an animated success mark: a circle and a check that draw
 * themselves in via `stroke-dashoffset`. The draw runs only when motion is
 * allowed; under `prefers-reduced-motion: reduce` (or `animate={false}`) the
 * final state renders at once. Pass `label` for a meaningful image
 * (`role="img"` + `aria-label`), or leave it out for a decorative mark.
 *
 * Adapted from Supabase packages/ui/src/components/SuccessCheck.tsx (Apache-2.0).
 */
import { forwardRef, useEffect, useState, type CSSProperties, type HTMLAttributes } from 'react';
import { cn } from './cn';
import { TONE_TEXT, type UiTone } from './tone';
import { prefersReducedMotion } from './reducedMotion';

export interface SuccessCheckProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** Rendered width and height in px. Defaults to 20. */
  readonly size?: number | undefined;
  /** Semantic tone for the stroke. Defaults to `good`. */
  readonly tone?: UiTone | undefined;
  /** Accessible name. Without it the mark is decorative (`aria-hidden`). */
  readonly label?: string | undefined;
  /** Draw the mark in on mount. Defaults to true (still skipped under reduced motion). */
  readonly animate?: boolean | undefined;
  /** Stroke width in SVG units (24-unit viewBox). Defaults to 2. */
  readonly strokeWidth?: number | undefined;
}

const STROKE_TRANSITION =
  'motion-safe:transition-[stroke-dashoffset] motion-safe:ease-out motion-reduce:transition-none';

export const SuccessCheck = forwardRef<HTMLSpanElement, SuccessCheckProps>(function SuccessCheck(
  { size = 20, tone = 'good', label, animate = true, strokeWidth = 2, className, style, ...rest },
  ref,
) {
  const [drawn, setDrawn] = useState(!animate);

  useEffect(() => {
    if (!animate || prefersReducedMotion() || typeof window.requestAnimationFrame !== 'function') {
      setDrawn(true);
      return undefined;
    }
    setDrawn(false);
    // Two frames so the undrawn offset paints before the transition starts.
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => setDrawn(true));
    });
    return () => {
      window.cancelAnimationFrame(outer);
      if (inner) window.cancelAnimationFrame(inner);
    };
  }, [animate]);

  const offset = drawn ? 0 : 1;
  const a11y = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': true } as const);

  return (
    <span
      ref={ref}
      {...rest}
      {...a11y}
      data-state={drawn ? 'drawn' : 'drawing'}
      className={cn('success-check inline-flex shrink-0', TONE_TEXT[tone], className)}
      style={{ width: size, height: size, ...style } satisfies CSSProperties}
    >
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <circle
          data-part="circle"
          cx="12"
          cy="12"
          r="10"
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={offset}
          className={cn(STROKE_TRANSITION, 'motion-safe:duration-[400ms]')}
          transform="rotate(-90 12 12)"
        />
        <path
          data-part="check"
          d="M7.5 12.5l3 3 6-6.5"
          pathLength={1}
          strokeDasharray="1"
          strokeDashoffset={offset}
          className={cn(STROKE_TRANSITION, 'motion-safe:duration-300 motion-safe:delay-300')}
        />
      </svg>
    </span>
  );
});
SuccessCheck.displayName = 'SuccessCheck';
