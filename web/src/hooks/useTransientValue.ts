import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A value that shows for a while, then falls back to `rest` — the "Copied" /
 * "Saved" / "Copy failed" flash on a button.
 *
 * Each `show` replaces the pending revert, so an earlier flash can never cut a
 * later one short (a second copy 1s after the first used to snap back to idle
 * at the first copy's deadline), and nothing is set after unmount.
 */
export function useTransientValue<T>(rest: T): [T, (value: T, durationMs: number) => void] {
  const [value, setValue] = useState<T>(rest);
  const restRef = useRef(rest);
  restRef.current = rest;
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
    },
    [],
  );

  const show = useCallback((next: T, durationMs: number) => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    setValue(next);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setValue(restRef.current);
    }, durationMs);
  }, []);

  return [value, show];
}
