import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { SampleInput } from '@/core/types';
import { problemContentIdForItem } from '@/content/catalog';
import { loadProblemBrief } from '@/content/loadProblemBrief';
import type { ProblemBrief } from '@/content/problemBriefs';
import type { Item } from '@/content/types';
import { invalidateContentProblem, pullContentProblemBrief } from '@/platform/api/contentApi';
import {
  getContentBodyCacheEpoch,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import { useAuthOptional } from '@/platform/session/authContext';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  usePracticeAccess,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/practiceAccess';

const MISSING_BRIEF_ACCESS: CatalogItemAccessState = { state: 'locked', reason: 'plan' };
const EMPTY_BRIEF_INPUTS = [] as const;

export function useProblemBrief(item: Item, inputs: readonly SampleInput[], enabled = true) {
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  const inheritedAccess = usePracticeAccess();
  const keyedAccess = useCatalogItemAccess(item.id);
  const access = item.id
    ? mergeCatalogItemAccess(inheritedAccess, keyedAccess)
    : MISSING_BRIEF_ACCESS;
  const readable =
    access.state === 'open' ||
    access.state === 'resolving' ||
    (access.state === 'locked' && access.read === true);
  const practiceAllowed = access.state === 'open';
  const briefInputs = practiceAllowed ? inputs : EMPTY_BRIEF_INPUTS;
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    item: Item;
    inputs: readonly SampleInput[];
    practiceAllowed: boolean;
    brief: ProblemBrief | null;
  } | null>(null);

  useEffect(() => {
    // `/api/auth/me` adopts the viewer and aborts every credentialed GET still
    // in flight. Starting the statement before that lands is a canceled read
    // followed by the same GET.
    if (!enabled || !readable || !authReady) return;
    let cancelled = false;
    void loadProblemBrief(item, pullContentProblemBrief, briefInputs, {
      withholdExecutableInputs: !practiceAllowed,
    })
      .then((brief) => {
        if (!cancelled) setLoaded({ item, inputs: briefInputs, practiceAllowed, brief });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ item, inputs: briefInputs, practiceAllowed, brief: null });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, authReady, cacheEpoch, enabled, briefInputs, item, practiceAllowed, readable]);

  const retry = useCallback(() => {
    invalidateContentProblem(problemContentIdForItem(item));
    setLoaded(null);
    setAttempt((current) => current + 1);
  }, [item]);
  // Sample inputs arrive after the statement (the animation plugin loads second).
  // Dropping the brief back to "loading" for that swap blanked the page the
  // learner was already reading. Keep the statement up until the refreshed copy
  // lands. A practice brief must not linger once practice is revoked.
  const active =
    enabled &&
    readable &&
    loaded?.item.id === item.id &&
    (loaded.practiceAllowed === practiceAllowed ||
      (loaded.practiceAllowed === false && practiceAllowed))
      ? loaded
      : null;
  return { brief: active?.brief, retry };
}
