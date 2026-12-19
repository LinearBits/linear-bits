/**
 * LoadingOpacity + ShimmerLine — refetch affordances.
 *
 * `LoadingOpacity` wraps content that is being refreshed in place: it dims
 * the content, marks it `aria-busy`, and (with `inert`) makes it
 * non-interactive until the data lands. `ShimmerLine` is a thin
 * indeterminate progress bar for the top of a panel; its sweep runs only
 * when motion is allowed.
 *
 * Adapted from Supabase apps/studio/components/ui/LoadingOpacity.tsx and
 * apps/studio/components/ui/ShimmerLine.tsx (Apache-2.0).
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  type ForwardedRef,
  type HTMLAttributes,
} from 'react';
import { cn } from './cn';

export interface LoadingOpacityProps extends HTMLAttributes<HTMLDivElement> {
  /** Whether the content is refetching. */
  readonly loading: boolean;
  /** Make the content inert (no focus, no clicks) while loading. Defaults to false. */
  readonly inert?: boolean | undefined;
  /** Class applied while loading. Defaults to `opacity-50`. */
  readonly dimClassName?: string | undefined;
}

function assignRef<T>(ref: ForwardedRef<T>, value: T | null): void {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}

export const LoadingOpacity = forwardRef<HTMLDivElement, LoadingOpacityProps>(
  function LoadingOpacity(
    { loading, inert = false, dimClassName = 'opacity-50', className, children, ...rest },
    ref,
  ) {
    const local = useRef<HTMLDivElement | null>(null);
    const setRef = useCallback(
      (node: HTMLDivElement | null) => {
        local.current = node;
        assignRef(ref, node);
      },
      [ref],
    );
    const makeInert = loading && inert;

    // Set the attribute directly: React 18 and 19 disagree on the `inert` prop.
    useEffect(() => {
      const node = local.current;
      if (!node) return;
      if (makeInert) node.setAttribute('inert', '');
      else node.removeAttribute('inert');
    }, [makeInert]);

    return (
      <div
        ref={setRef}
        {...rest}
        aria-busy={loading || undefined}
        data-loading={loading || undefined}
        className={cn(
          'loading-opacity motion-safe:transition-opacity motion-safe:duration-200',
          loading ? dimClassName : 'opacity-100',
          makeInert && 'pointer-events-none select-none',
          className,
        )}
      >
        {children}
      </div>
    );
  },
);
LoadingOpacity.displayName = 'LoadingOpacity';

export interface ShimmerLineProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
  /** Show the bar. Defaults to true. */
  readonly active?: boolean | undefined;
  /** Accessible name of the progress bar. Defaults to "Loading". */
  readonly label?: string | undefined;
  /** Keep the bar's height when inactive so the layout does not shift. */
  readonly reserveSpace?: boolean | undefined;
}

export const ShimmerLine = forwardRef<HTMLDivElement, ShimmerLineProps>(function ShimmerLine(
  { active = true, label = 'Loading', reserveSpace = false, className, ...rest },
  ref,
) {
  if (!active) {
    return reserveSpace ? (
      <div ref={ref} aria-hidden="true" className={cn('shimmer-line h-0.5 w-full', className)} />
    ) : null;
  }
  return (
    <div
      ref={ref}
      role="progressbar"
      aria-label={label}
      aria-busy="true"
      {...rest}
      className={cn('shimmer-line relative h-0.5 w-full overflow-hidden bg-accent/15', className)}
    >
      <div
        data-part="bar"
        className="absolute inset-0 bg-accent motion-safe:animate-shimmer-x motion-reduce:opacity-60"
      />
    </div>
  );
});
ShimmerLine.displayName = 'ShimmerLine';
