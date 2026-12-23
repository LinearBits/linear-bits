import { useCallback, useSyncExternalStore } from 'react';
import {
  getBackendStatus,
  subscribeBackendStatus,
  type BackendStatus,
} from '@/lib/network/backendStatus';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

/**
 * Subscribe to backend reachability. The same snapshot serves the server render,
 * so a prerendered page never claims an outage it has not observed.
 */
export function useBackendStatus(): BackendStatus {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeBackendStatus(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => getBackendStatus(runtime), [runtime]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
