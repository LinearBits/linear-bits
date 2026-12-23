import type { QueryClient } from '@tanstack/react-query';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  registerAccountSessionRefresh,
  registerAccountSessionReset,
} from '@/lib/session/accountSession';

/**
 * Offline, a read fails and says so. React Query's default holds it back
 * instead, which leaves the screen on its loading state until the network
 * returns, reads that never touch the network included.
 */
export const OFFLINE_READS = { networkMode: 'always', refetchOnReconnect: true } as const;

/**
 * Emptying the cache silently cancels reads still in flight, and a mounted
 * reader that does not re-render on the new identity would wait on one forever.
 */
function restartOrphanedReads(client: QueryClient, drop: () => void): void {
  const inFlight = client.getQueryCache().findAll({ type: 'active', fetchStatus: 'fetching' });
  const observers = inFlight.flatMap((query) => [...query.observers]);
  drop();
  if (observers.length === 0) return;
  // After subscribers have rendered the next identity, so keys that carry it have moved on.
  setTimeout(() => {
    for (const observer of observers) {
      const query = observer.getCurrentQuery();
      if (client.getQueryCache().get(query.queryHash) !== query && observer.hasListeners())
        observer.setOptions(observer.options);
    }
  }, 0);
}

export function connectRuntimeQueries(runtime: AppRuntime): () => void {
  const client = runtime.queryClient;
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({
    ...defaults,
    queries: { ...defaults.queries, ...OFFLINE_READS },
    mutations: { ...defaults.mutations, networkMode: 'always' },
  });
  const stopReset = registerAccountSessionReset(() =>
    restartOrphanedReads(client, () => runtime.resetAccountState()),
  );
  const stopRefresh = registerAccountSessionRefresh(() => runtime.refreshAccountState());
  return () => {
    stopReset();
    stopRefresh();
  };
}
