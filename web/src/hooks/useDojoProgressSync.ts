import { useCallback, useEffect, useId, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { queryClient } from '@/platform/api/query/queryClient';
import { useOnPageHidden } from '@/lib/utils/onPageHidden';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  dojoProgressClearedEpoch,
  enableDojoProgressSync,
  flushDojoProgressSync,
  subscribeDojoProgressCleared,
  suspendDojoProgressSync,
} from '@/store/dojo/dojoProgressSync';

/** Mounted surfaces sharing the one sync: the last to unmount suspends it. */
const DOJO_PROGRESS_SYNC_HOSTS_TOKEN = createRuntimeToken<{ mountedHosts: number }>(
  'hooks/dojoProgressSyncHosts',
);

/**
 * Starts progress sync for a signed-in learner entitled to save progress. Returns
 * whether the current session's initial restore is pending. Games resolve their
 * starting level after that restore attempt so a cold launch honors saved unlocks.
 */
export function useDojoProgressSync(): boolean {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const userId = auth?.userId ?? null;
  const isAnonymous = auth?.isAnonymous ?? true;
  const authLoading = auth?.loading ?? false;
  const { savesToAccount, pending } = usePersonalizationAccess({ source: 'dojo-progress' });
  const subscribeCleared = useCallback(
    (listener: () => void) => subscribeDojoProgressCleared(listener, runtime),
    [runtime],
  );
  const readCleared = useCallback(() => dojoProgressClearedEpoch(runtime), [runtime]);
  const clearedEpoch = useSyncExternalStore(subscribeCleared, readCleared, readCleared);
  const mountId = useId();
  const syncUserId = !isAnonymous && savesToAccount ? userId : null;
  const scope = JSON.stringify([userId, auth?.identityEpoch ?? null, clearedEpoch]);
  const restoreQuery = useQuery(
    {
      queryKey: ['dojo', 'progress-sync', syncUserId, scope, mountId],
      queryFn: () => {
        const settled = syncUserId ? scope : null;
        return enableDojoProgressSync(syncUserId, runtime).then(
          () => settled,
          () => settled,
        );
      },
      enabled: !authLoading && !pending,
      staleTime: 0,
      gcTime: 0,
    },
    queryClient,
  );
  const restoredScope = restoreQuery.data ?? null;

  useEffect(() => {
    const hosts = runtime.get(DOJO_PROGRESS_SYNC_HOSTS_TOKEN, () => ({ mountedHosts: 0 }));
    hosts.mountedHosts += 1;
    return () => {
      flushDojoProgressSync(runtime);
      hosts.mountedHosts -= 1;
      if (hosts.mountedHosts === 0) suspendDojoProgressSync(runtime);
    };
  }, [runtime]);

  const flush = useCallback(() => flushDojoProgressSync(runtime), [runtime]);
  useOnPageHidden(flush);
  return restoredScope !== scope && (authLoading || pending || syncUserId !== null);
}
