import { useCallback, useEffect, useRef } from 'react';
import { useOnPageHidden } from '@/lib/utils/onPageHidden';

/**
 * Schedule a write; flush on blur, run, unmount and page hide so typing does
 * not hit storage every key. A reload or tab close never unmounts.
 */
export function useDebouncedWrite<T>(
  write: (value: T) => void,
  delayMs = 300,
): {
  schedule: (value: T) => void;
  flush: () => void;
} {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRef = useRef<T | undefined>(undefined);
  const writeRef = useRef(write);
  writeRef.current = write;

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (pendingRef.current === undefined) return;
    const value = pendingRef.current;
    pendingRef.current = undefined;
    writeRef.current(value);
  }, []);

  const schedule = useCallback(
    (value: T) => {
      pendingRef.current = value;
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(flush, delayMs);
    },
    [delayMs, flush],
  );

  useEffect(() => () => flush(), [flush]);
  useOnPageHidden(flush);

  return { schedule, flush };
}
