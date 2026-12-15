import { useEffect, useState } from 'react';

/**
 * Latest `value` after `delayMs` of quiet. Used so a keystroke does not
 * immediately kick off an O(catalog) scan; empty-string callers that need
 * instant recents should skip this hook and read the live value.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    if (delayMs <= 0) {
      setDebounced(value);
      return;
    }
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [delayMs, value]);

  return debounced;
}
