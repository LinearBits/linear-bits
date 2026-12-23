import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import type { CatalogLockReason } from '@/content/catalogLock';
import { patternQuestFromCheckpoint } from '@/content/patternQuests/fromApi';
import { patternQuestIdForTopic, type PatternQuestDef } from '@/content/patternQuests/types';
import {
  getContentBodyCacheEpoch,
  loadContentCheckpointResult,
  retryContentCheckpointResult,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';

/**
 * Why the server withheld the quest, when it did. The locked payload is a 200
 * with `locked: true` and no questions, which is not a missing quest.
 */
function lockReason(data: unknown): CatalogLockReason | null {
  if (data === null || typeof data !== 'object') return null;
  const payload = data as { locked?: unknown; unlock?: unknown };
  if (payload.locked !== true) return null;
  const unlock = payload.unlock;
  const requiresAuth =
    unlock !== null &&
    typeof unlock === 'object' &&
    (unlock as { requires_auth?: unknown }).requires_auth === true;
  return requiresAuth ? 'sign-in' : 'plan';
}

type PatternQuestAnswer = Readonly<{
  quest: PatternQuestDef | null;
  locked: CatalogLockReason | null;
  failed: boolean;
}>;

const EMPTY_ANSWER: PatternQuestAnswer = { quest: null, locked: null, failed: false };

/**
 * Resolve a Pattern Quest from the entitlement-aware checkpoint API. Authored
 * banks are seed inputs and must never be a browser fallback.
 *
 * `reload` drops the cached payload and fetches the quest again, for a session
 * the server says was answered against a version that is no longer published.
 */
export function usePatternQuest(topicId: string | undefined): {
  quest: PatternQuestDef | null;
  loading: boolean;
  locked: CatalogLockReason | null;
  /** The request failed for a reason other than "no such quest" (network, 5xx). */
  failed: boolean;
  reload: () => void;
} {
  const [reloads, setReloads] = useState(0);
  // The body caches clear on sign-in, sign-out, a plan change and a problem
  // grant. A quest read under the previous audience (locked for a guest who
  // has since signed in, or open for an account that has since left) must be
  // read again, as CheckpointSurface does.
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );

  const query = useMemo(
    () =>
      topicId
        ? accountQuery<PatternQuestAnswer>(
            ['learning', 'pattern-quest', topicId, cacheEpoch, reloads],
            async () => {
              const id = patternQuestIdForTopic(topicId);
              const request =
                reloads > 0 ? retryContentCheckpointResult(id) : loadContentCheckpointResult(id);
              try {
                const result = await request;
                if (!result.ok) {
                  return {
                    quest: null,
                    locked: null,
                    failed: result.status !== 404,
                  };
                }
                if (!result.data) return EMPTY_ANSWER;
                const reason = lockReason(result.data);
                if (reason) return { quest: null, locked: reason, failed: false };
                return {
                  quest: patternQuestFromCheckpoint(result.data),
                  locked: null,
                  failed: false,
                };
              } catch {
                return { quest: null, locked: null, failed: true };
              }
            },
            { staleTime: 0 },
          )
        : null,
    [cacheEpoch, reloads, topicId],
  );
  const result = useAccountQuery(query);
  const reload = useCallback(() => setReloads((count) => count + 1), []);

  if (!topicId) {
    return { quest: null, loading: false, locked: null, failed: false, reload };
  }
  const answer = result.data ?? EMPTY_ANSWER;
  return {
    quest: answer.quest,
    loading: result.isPending,
    locked: answer.locked,
    failed: answer.failed || result.isError,
    reload,
  };
}
