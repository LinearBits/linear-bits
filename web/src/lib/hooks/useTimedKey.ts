import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A key that reverts to `null` `durationMs` after it was last marked: the timer
 * behind "Copied"-style flashes. Each mark replaces the pending timer, so an
 * earlier mark (even of the same key) never clears a later one, and nothing is
 * scheduled or set once the owner unmounts. Lives in `lib` so `components` can
 * use it; `useKeyedCopyFeedback` adds the clipboard write on top.
 */
export function useTimedKey<K>(durationMs: number) {
  const [key, setKey] = useState<K | null>(null);
  const timer = useRef<number | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
    };
  }, []);

  const mark = useCallback(
    (next: K) => {
      if (!mounted.current) return;
      setKey(next);
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        if (mounted.current) setKey(null);
      }, durationMs);
    },
    [durationMs],
  );

  /** Clear immediately. */
  const reset = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (mounted.current) setKey(null);
  }, []);

  return { key, mark, reset };
}
