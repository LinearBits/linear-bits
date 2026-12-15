import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Chrome selection that paints on the click frame while navigation (and the
 * heavy Shell remount beside it) runs.
 *
 * `settledKey` is the source of truth once the address bar / route catches up;
 * {@link select} sets a pending key immediately, then runs `navigate` on the
 * same turn. Navigation used to sit in `startTransition`, but after sign-in
 * the learning hydrate floods urgent store updates and those transitions
 * never commit — the row lights up and the page stays put.
 */
export function useOptimisticNavKey<T extends string | null | undefined>(settledKey: T) {
  const [pendingKey, setPendingKey] = useState<T | null>(null);
  // Ref mirrors pending so a second click in the same frame (before re-render)
  // does not schedule duplicate navigations.
  const pendingRef = useRef<T | null>(null);

  useEffect(() => {
    pendingRef.current = null;
    setPendingKey(null);
  }, [settledKey]);

  const activeKey = (pendingKey ?? settledKey) as T;

  // A navigate that returns false refused (e.g. a recording-leave prompt was
  // cancelled): the settled key never moves, so the painted key must go.
  const run = useCallback((next: T, navigate: () => unknown) => {
    pendingRef.current = next;
    setPendingKey(next);
    if (navigate() !== false || pendingRef.current !== next) return;
    pendingRef.current = null;
    setPendingKey(null);
  }, []);

  // `next` is widened to string so callers can pass nav item ids without
  // forcing every call site onto the settled-key literal union.
  const select = useCallback(
    (next: string, navigate: () => unknown) => {
      if (next === settledKey || next === pendingRef.current) return;
      run(next as T, navigate);
    },
    [run, settledKey],
  );

  /** Always schedule navigation (close → neighbor handoff, redirects). */
  const selectForce = useCallback(
    (next: string | null, navigate: () => unknown) => {
      run(next as T, navigate);
    },
    [run],
  );

  /**
   * Same as {@link selectForce}. Kept as a named alias so Library call sites
   * still read as "this click must land on this frame".
   */
  const selectForceImmediate = selectForce;

  return { activeKey, pendingKey, select, selectForce, selectForceImmediate, setPendingKey };
}
