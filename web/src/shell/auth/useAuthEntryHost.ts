import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  createAuthEntryHostId,
  primaryAuthEntryHostId,
  registerAuthEntryHost,
  subscribeAuthEntryHosts,
} from './authEvents';

/**
 * Register a sign-in control as one of the page's auth entry points.
 *
 * Returns whether this is the primary one: the single owner of page-wide
 * signals (an OAuth callback error) that would otherwise be answered once
 * per mounted control.
 */
export function useAuthEntryHost(priority: number): boolean {
  const idRef = useRef<number | null>(null);
  if (idRef.current === null) idRef.current = createAuthEntryHostId();
  const id = idRef.current;

  useEffect(() => registerAuthEntryHost({ id, priority }), [id, priority]);

  const subscribe = useCallback((listener: () => void) => subscribeAuthEntryHosts(listener), []);
  return useSyncExternalStore(
    subscribe,
    () => primaryAuthEntryHostId() === id,
    () => false,
  );
}
