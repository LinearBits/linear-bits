import { useRef, useState } from 'react';

type Callbacks = Record<string, (...args: never[]) => unknown>;

/**
 * The same callbacks, with identities fixed on first render, each calling the
 * latest version passed in. Memoised chrome beside the board can take them
 * and skip the board's pan and zoom frames. The keys are read once.
 */
export function useStableCallbacks<T extends Callbacks>(callbacks: T): T {
  const latest = useRef(callbacks);
  latest.current = callbacks;
  const [stable] = useState(() => {
    const fixed: Record<string, (...args: unknown[]) => unknown> = {};
    for (const key of Object.keys(callbacks))
      fixed[key] = (...args) => (latest.current[key] as (...args: unknown[]) => unknown)(...args);
    return fixed as unknown as T;
  });
  return stable;
}
