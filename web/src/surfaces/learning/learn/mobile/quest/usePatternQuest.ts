import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { CatalogLockReason } from '@/content/catalogLock';
import { patternQuestFromCheckpoint } from '@/content/patternQuests/fromApi';
import { patternQuestIdForTopic, type PatternQuestDef } from '@/content/patternQuests/types';
import {
  getContentBodyCacheEpoch,
  loadContentCheckpointResult,
  retryContentCheckpointResult,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';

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
  const [quest, setQuest] = useState<PatternQuestDef | null>(null);
  const [locked, setLocked] = useState<CatalogLockReason | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(Boolean(topicId));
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

  useEffect(() => {
    setQuest(null);
    setLocked(null);
    setFailed(false);
    if (!topicId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const id = patternQuestIdForTopic(topicId);
    const request =
      reloads > 0 ? retryContentCheckpointResult(id) : loadContentCheckpointResult(id);
    void request
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) {
          if (result.status !== 404) setFailed(true);
          return;
        }
        if (!result.data) return;
        const reason = lockReason(result.data);
        if (reason) setLocked(reason);
        else setQuest(patternQuestFromCheckpoint(result.data));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // `reloads` only ever changes through `reload`, for the topic on screen.
  }, [topicId, reloads, cacheEpoch]);

  const reload = useCallback(() => setReloads((count) => count + 1), []);

  return { quest, loading, locked, failed, reload };
}
