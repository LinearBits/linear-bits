import { useRef } from 'react';
import { useLiveCatalog } from '@/content/catalogStore';
import { srsSnapshot } from '@/store/persistence';
import { schedulableSrsCards } from '@/store/study';
import {
  continueReviewSession,
  resumeOrStartServerReviewSession,
  startReviewSession,
  useReviewOwnerGuard,
} from '@/store/study/reviewSession';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAuthOptional } from '@/platform/session/authContext';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';

/** Opens the next spaced-review card: the session under way, else what is due now. */
export function useStartReview(): () => Promise<void> {
  const ownerId = useAuthOptional()?.userId ?? '';
  const isCurrentOwner = useReviewOwnerGuard(ownerId);
  const catalog = useLiveCatalog();
  const { openProblem } = useWorkspaceNavigation();
  const { allowed } = useMemorizationEntitlement();
  const reviewAllowedRef = useRef(allowed);
  reviewAllowedRef.current = allowed;

  return async () => {
    if (!reviewAllowedRef.current || !isCurrentOwner(ownerId)) return;
    const cards = schedulableSrsCards(srsSnapshot().cards, catalog);
    const freshDue = Object.values(cards)
      .filter((card) => card.due <= Date.now())
      .sort((a, b) => a.due - b.due)
      .map((card) => card.problemId);
    const local =
      continueReviewSession(cards, ownerId) ||
      (freshDue.length ? startReviewSession(freshDue, ownerId) : null);
    if (local) {
      openProblem(local, { stage: 'run' });
      return;
    }
    const id = await resumeOrStartServerReviewSession(
      cards,
      ownerId,
      catalog,
      () => isCurrentOwner(ownerId) && reviewAllowedRef.current,
    );
    if (id && isCurrentOwner(ownerId) && reviewAllowedRef.current)
      openProblem(id, { stage: 'run' });
  };
}
