import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
  const runtime = useAppRuntime();
  const idRef = useRef<number | null>(null);
  if (idRef.current === null) idRef.current = createAuthEntryHostId(runtime);
  const id = idRef.current;

  useEffect(() => registerAuthEntryHost(runtime, { id, priority }), [id, priority, runtime]);

  const subscribe = useCallback(
    (listener: () => void) => subscribeAuthEntryHosts(runtime, listener),
    [runtime],
  );
  const getSnapshot = useCallback(() => primaryAuthEntryHostId(runtime) === id, [id, runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
