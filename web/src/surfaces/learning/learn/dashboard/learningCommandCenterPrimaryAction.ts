import { useRef } from 'react';
import type { Catalog } from '@/content/catalog';
import { isMlRankedPolicy } from '@/domain/learn/recommendations';
import { track } from '@/lib/analytics/track';
import { useExperimentVariant } from '@/lib/analytics/useExperimentVariant';
import type { LockHold } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import type { SrsCard } from '@/store/persistence';
import {
  resumeOrStartServerReviewSession,
  useReviewOwnerGuard,
  type ActiveReview,
} from '@/store/study/reviewSession';
import type { FocusHeroProps } from './LearnerCard';
import { firstOpenMission, primaryCtaLabel } from './learningCommandCenterModel';
import type { useCommandCenterRecommendation } from './learningCommandCenterRecommendation';
import type { LearningMission } from './learningInsights';

interface PrimaryActionInput {
  catalog: Catalog;
  missions: LearningMission[];
  recommendation: ReturnType<typeof useCommandCenterRecommendation>;
  scheduled: Record<string, SrsCard>;
  ownerId: string;
  reviewAllowed: boolean;
  dueCount: number;
  activeReview: ActiveReview | null;
  lockHold: LockHold;
  isPracticeBlocked: (itemId: string) => boolean;
  /** First-run hands the masthead to the welcome; the hero stands down. */
  heroShown: boolean;
  onRefreshPlan: () => void;
  onOpenProblem: (id: string, options?: { stage?: string }) => void;
}

/**
 * The header's one next action — the recommendation when one is shown, else
 * the first open mission — and the mission starter the run queue shares.
 */
export function useCommandCenterPrimaryAction({
  catalog,
  missions,
  recommendation: { recommendation, recordStarted, dismiss, sendFeedback },
  scheduled,
  ownerId,
  reviewAllowed,
  dueCount,
  activeReview,
  lockHold,
  isPracticeBlocked,
  heroShown,
  onRefreshPlan,
  onOpenProblem,
}: PrimaryActionInput) {
  const isCurrentOwner = useReviewOwnerGuard(ownerId);
  const reviewAllowedRef = useRef(reviewAllowed);
  reviewAllowedRef.current = reviewAllowed;
  const reviewStartInFlight = useRef<{ ownerId: string } | null>(null);
  const startMission = async (mission: LearningMission) => {
    if (!isCurrentOwner(ownerId)) return;
    // Saved batch review needs a signed-in account and the review release flag.
    if (mission.id === 'review' && reviewAllowedRef.current) {
      if (reviewStartInFlight.current?.ownerId === ownerId) return;
      const attempt = { ownerId };
      reviewStartInFlight.current = attempt;
      let id: string | null = null;
      try {
        id = await resumeOrStartServerReviewSession(
          scheduled,
          ownerId,
          catalog,
          () =>
            isCurrentOwner(ownerId) &&
            reviewAllowedRef.current &&
            reviewStartInFlight.current === attempt,
        );
      } catch {
        id = null;
      } finally {
        if (reviewStartInFlight.current === attempt) reviewStartInFlight.current = null;
      }
      if (!isCurrentOwner(ownerId) || !reviewAllowedRef.current) return;
      if (id) {
        onOpenProblem(id, { stage: 'run' });
        return;
      }
    }
    if (mission.itemId) {
      // With nothing due the review slot is "Begin with <next item>": a problem
      // the learner has not seen opens on Understand, not Run.
      const realReview =
        mission.id === 'review' &&
        reviewAllowedRef.current &&
        (dueCount > 0 || Boolean(activeReview));
      onOpenProblem(mission.itemId, realReview ? { stage: 'run' } : undefined);
    }
  };

  const firstMission = firstOpenMission(missions, isPracticeBlocked);
  const primaryItemId = recommendation?.itemId ?? firstMission?.itemId;
  // The last-resort fallback in firstOpenMission is reached only when EVERY
  // mission is paywalled, and then the CTA does open a locked item — routed
  // through the central wall, so the click is correct, but a button promising
  // practice is not. Name it what it does, in the queue's own vocabulary.
  const primaryLocked = Boolean(primaryItemId && isPracticeBlocked(primaryItemId));
  const primaryVariant = useExperimentVariant(
    'dashboard-primary-cta-copy',
    Boolean(recommendation && primaryItemId),
  );

  const startPrimary = () => {
    if (lockHold === 'unconfirmed') {
      onRefreshPlan();
      return;
    }
    if (lockHold) return;
    if (recommendation) {
      track('dashboard_primary_cta_click', {
        context: 'recommendation',
        variant: primaryVariant,
      });
      recordStarted();
      onOpenProblem(recommendation.itemId);
      return;
    }
    if (firstMission) void startMission(firstMission);
  };

  const title = recommendation
    ? recommendation.title
    : firstMission
      ? (firstMission.itemId && catalog.getItem(firstMission.itemId)?.title) || firstMission.title
      : 'Pick your next problem';
  const hero: FocusHeroProps | null = heroShown
    ? {
        title,
        ...(primaryItemId ? { itemId: primaryItemId } : {}),
        ...(recommendation
          ? {
              recommendationId: recommendation.id,
              ...(recommendation.reason ? { reason: recommendation.reason } : {}),
              reasonCode: recommendation.reasonCode,
              ...(isMlRankedPolicy(recommendation.policyVersion) ? { mlRanked: true } : {}),
              feedbackOptions: recommendation.feedbackOptions,
              ...(recommendation.dismissible ? { onDismiss: dismiss } : {}),
              onFeedback: sendFeedback,
            }
          : {}),
        primaryLabel: primaryCtaLabel({
          lockHold,
          locked: primaryLocked,
          recommended: Boolean(recommendation),
          variant: primaryVariant,
          continuesReview: firstMission?.id === 'review' && Boolean(activeReview),
        }),
        primaryDisabled: !primaryItemId,
        onPrimary: startPrimary,
      }
    : null;

  return { hero, startMission };
}
