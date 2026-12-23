import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Item } from '@/content/types';
import type { CheckpointDef } from '@/content/checkpoints/types';
import { checkpointFromApi } from '@/content/checkpoints/fromApi';
import {
  getContentBodyCacheEpoch,
  invalidateContentCheckpointResult,
  loadContentCheckpointResult,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useNeighborPrefetch } from '@/surfaces/learning/learn/studio/prefetchStudioNeighbors';
import { useAuthOptional } from '@/platform/session/authContext';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';

export type CheckpointLoadOutcome = {
  scope: string;
  checkpoint: CheckpointDef | null;
  loadError: string | null;
  attemptVersion: number;
};

export function useCheckpointLoader(item: Pick<Item, 'id' | 'contentVersion'>) {
  const scope = JSON.stringify([item.id, item.contentVersion]);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [contentResetting, setContentResetting] = useState(false);
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  const authReady = useAuthOptional()?.loading !== true;
  const neighborPrefetch = useNeighborPrefetch();
  const lastRequestedContentRef = useRef({ id: item.id, contentVersion: item.contentVersion });
  const loadedStateRef = useRef<{
    scope: string;
    checkpoint: CheckpointDef | null;
    json: string;
    attemptVersion: number;
  } | null>(null);

  const checkpointQuery = useMemo(
    () =>
      authReady
        ? accountQuery<CheckpointLoadOutcome>(
            ['learning', 'checkpoint', item.id, item.contentVersion, cacheEpoch, loadAttempt],
            async () => {
              const previousRequest = lastRequestedContentRef.current;
              const sameContent =
                previousRequest.id === item.id &&
                previousRequest.contentVersion === item.contentVersion;
              if (previousRequest.id === item.id && !sameContent) {
                invalidateContentCheckpointResult(item.id);
              }
              lastRequestedContentRef.current = {
                id: item.id,
                contentVersion: item.contentVersion,
              };
              const previousLoaded = loadedStateRef.current;
              // A cache-epoch refetch (plan or audience change) of the checkpoint already on
              // screen keeps the open attempt: unmounting it threw every selected answer away.
              const keepOpenAttempt =
                sameContent && previousLoaded?.scope === scope && previousLoaded.checkpoint != null;

              const finish = (next: CheckpointDef | null, loadError: string | null) => {
                const json = JSON.stringify(next);
                if (
                  keepOpenAttempt &&
                  previousLoaded &&
                  previousLoaded.json === json &&
                  !loadError
                ) {
                  return {
                    scope,
                    checkpoint: previousLoaded.checkpoint,
                    loadError: null,
                    attemptVersion: previousLoaded.attemptVersion,
                  };
                }
                const nextVersion = (previousLoaded?.attemptVersion ?? 0) + 1;
                loadedStateRef.current = {
                  scope,
                  checkpoint: next,
                  json,
                  attemptVersion: nextVersion,
                };
                return { scope, checkpoint: next, loadError, attemptVersion: nextVersion };
              };

              try {
                const result = await loadContentCheckpointResult(item.id, item.contentVersion);
                if (result.ok && result.data) {
                  neighborPrefetch.curriculum(item.id);
                  return finish(checkpointFromApi(result.data), null);
                }
                if (keepOpenAttempt && previousLoaded) {
                  return {
                    scope,
                    checkpoint: previousLoaded.checkpoint,
                    loadError: null,
                    attemptVersion: previousLoaded.attemptVersion,
                  };
                }
                if (result.ok) {
                  return finish(null, 'Response was empty — please try again');
                }
                return finish(
                  null,
                  humanizeRequestError(result, 'Could not load this checkpoint.'),
                );
              } catch {
                if (keepOpenAttempt && previousLoaded) {
                  return {
                    scope,
                    checkpoint: previousLoaded.checkpoint,
                    loadError: null,
                    attemptVersion: previousLoaded.attemptVersion,
                  };
                }
                return finish(null, 'Checkpoint could not be loaded.');
              }
            },
            { staleTime: Infinity },
          )
        : null,
    [authReady, cacheEpoch, item.contentVersion, item.id, loadAttempt, neighborPrefetch, scope],
  );
  const checkpointResult = useAccountQuery(checkpointQuery);
  const previousSameScope =
    loadedStateRef.current?.scope === scope && loadedStateRef.current.checkpoint != null
      ? { ...loadedStateRef.current, loadError: null }
      : undefined;
  const currentLoaded = contentResetting
    ? undefined
    : checkpointResult.data?.scope === scope
      ? checkpointResult.data
      : checkpointResult.isPending
        ? previousSameScope
        : undefined;

  useEffect(() => {
    if (contentResetting && checkpointResult.isFetched && !checkpointResult.isFetching) {
      setContentResetting(false);
    }
  }, [checkpointResult.isFetched, checkpointResult.isFetching, contentResetting]);

  const reloadCheckpoint = () => {
    invalidateContentCheckpointResult(item.id);
    setLoadAttempt((current) => current + 1);
  };

  const resetForContentChange = () => {
    loadedStateRef.current = null;
    setContentResetting(true);
    reloadCheckpoint();
  };

  return {
    scope,
    currentLoaded,
    checkpoint: currentLoaded ? currentLoaded.checkpoint : undefined,
    loadError: currentLoaded?.loadError ?? null,
    reloadCheckpoint,
    resetForContentChange,
  };
}
