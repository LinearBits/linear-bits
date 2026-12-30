import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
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
import {
  accountQuery,
  invalidateAccountQueries,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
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
  const runtime = useAppRuntime();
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
  const sampleKey = useMemo(
    () =>
      briefInputs.map(({ id, label, hint, value }, index) => [
        id,
        label,
        hint,
        index < 2 ? formatJsonDisplay(value) : null,
      ]),
    [briefInputs],
  );
  const cacheEpoch = useSyncExternalStore(
    (listener) => subscribeContentBodyCacheEpoch(listener, runtime),
    () => getContentBodyCacheEpoch(runtime),
    () => getContentBodyCacheEpoch(runtime),
  );
  // `/api/auth/me` adopts the viewer and aborts every credentialed GET still
  // in flight. Starting the statement before that lands is a canceled read
  // followed by the same GET.
  const canQuery = enabled && readable && authReady;
  const query = useMemo(
    () =>
      canQuery
        ? accountQuery<ProblemBrief | null>(
            ['learning', 'problem-brief', item.id, practiceAllowed, cacheEpoch, sampleKey],
            () =>
              loadProblemBrief(
                item,
                pullContentProblemBrief,
                briefInputs,
                { withholdExecutableInputs: !practiceAllowed },
                runtime,
              ).catch(() => null),
            { staleTime: Infinity },
          )
        : null,
    [briefInputs, cacheEpoch, canQuery, item, practiceAllowed, runtime, sampleKey],
  );
  const { data } = useAccountQuery(query);
  const lastLoadedRef = useRef<{
    itemId: string;
    practiceAllowed: boolean;
    brief: ProblemBrief | null;
  } | null>(null);
  if (canQuery && data !== undefined) {
    lastLoadedRef.current = { itemId: item.id, practiceAllowed, brief: data };
  }

  const retry = useCallback(() => {
    lastLoadedRef.current = null;
    invalidateContentProblem(problemContentIdForItem(item), runtime);
    void invalidateAccountQueries(['learning', 'problem-brief', item.id]);
  }, [item, runtime]);

  // Sample inputs arrive after the statement (the animation plugin loads second).
  // Dropping the brief back to "loading" for that swap blanked the page the
  // learner was already reading. Keep the statement up until the refreshed copy
  // lands. A practice brief must not linger once practice is revoked.
  const previous = lastLoadedRef.current;
  const fallbackBrief =
    previous &&
    previous.itemId === item.id &&
    (previous.practiceAllowed === practiceAllowed ||
      (previous.practiceAllowed === false && practiceAllowed))
      ? previous.brief
      : undefined;
  return { brief: canQuery ? (data !== undefined ? data : fallbackBrief) : undefined, retry };
}
