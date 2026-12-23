import { useEffect, useId, useSyncExternalStore } from 'react';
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
  // AuthProvider already resolved (or is resolving) identity for the whole app —
  // pass it straight through instead of dojoProgressSync issuing its own duplicate
  // /api/auth/me. enableDojoProgressSync is safe to call repeatedly (generation
  // token + per-account hydration), so re-running this as auth settles just confirms or
  // corrects the decision rather than duplicating work. Optional variant: this hook
  // mounts in provider-less test renders too, where a hard useAuth() would throw.
  const auth = useAuthOptional();
  const userId = auth?.userId ?? null;
  const isAnonymous = auth?.isAnonymous ?? true;
  const authLoading = auth?.loading ?? false;
  const { savesToAccount, pending } = usePersonalizationAccess({ source: 'dojo-progress' });
  // An account reset (useLearningSync) clears Dojo progress and switches sync off,
  // possibly after this effect already ran for the same identity — re-run it.
  const clearedEpoch = useSyncExternalStore(
    subscribeDojoProgressCleared,
    dojoProgressClearedEpoch,
    dojoProgressClearedEpoch,
  );
  const mountId = useId();
  const syncUserId = !isAnonymous && savesToAccount ? userId : null;
  const scope = JSON.stringify([userId, auth?.identityEpoch ?? null, clearedEpoch]);
  const restoreQuery = useQuery(
    {
      queryKey: ['dojo', 'progress-sync', syncUserId, scope, mountId],
      queryFn: () => {
        const settled = syncUserId ? scope : null;
        return enableDojoProgressSync(syncUserId).then(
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
    // Flush first (it captures pending ids synchronously), then suspend: pushes
    // stop until the next mount, but the hydrated account and any failed-push
    // retries survive, so reopening a Dojo does not re-pull and re-PUT every row.
    // Suspending also invalidates an enable still in flight, so it waits for the
    // last surface: closing a game dialog must not cut the Library's pull short.
    const hosts = runtime.get(DOJO_PROGRESS_SYNC_HOSTS_TOKEN, () => ({ mountedHosts: 0 }));
    hosts.mountedHosts += 1;
    return () => {
      flushDojoProgressSync();
      hosts.mountedHosts -= 1;
      if (hosts.mountedHosts === 0) suspendDojoProgressSync();
    };
  }, [runtime]);

  useOnPageHidden(flushDojoProgressSync);
  return restoredScope !== scope && (authLoading || pending || syncUserId !== null);
}
