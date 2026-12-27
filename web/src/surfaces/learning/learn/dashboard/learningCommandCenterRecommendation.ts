import { useEffect, useMemo, useState } from 'react';
import type { RecommendationFeedback } from '@linearbits/shared';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import { selectLearningRecommendation } from '@/domain/learn/recommendations';
import { buildRecommendationSignals } from '@/domain/learn/recommendationSignals';
import { useServerRecommendations } from '@/hooks/useServerRecommendations';
import { useSkillMastery } from '@/hooks/useSkillMastery';
import { track } from '@/lib/analytics/track';
import type { ProgressData, SrsCard } from '@/store/persistence';
import { recordLearningEvent } from '@/store/persistence/learningEventQueue';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { recommendationEvent } from './learningCommandCenterModel';
import type { LearningMission } from './learningInsights';

interface RecommendationInput {
  catalog: Catalog;
  progressStats: ProgressData['stats'];
  stateFor: (item: Item) => { mastered: boolean; completed: boolean };
  missions: LearningMission[];
  reviewQueue: string[];
  scheduled: Record<string, SrsCard>;
  isPracticeBlocked: (itemId: string) => boolean;
  /** False while the hero stands down (first-run): no impression can convert then. */
  heroShown: boolean;
}

/**
 * The hero's recommendation: the server's pick when it has one the learner can
 * practice, else the deterministic client pick. Owns the session dismissal and
 * the impression / start / dismiss / feedback events for it.
 */
export function useCommandCenterRecommendation({
  catalog,
  progressStats,
  stateFor,
  missions,
  reviewQueue,
  scheduled,
  isPracticeBlocked,
  heroShown,
}: RecommendationInput) {
  const accountId = useAuthOptional()?.userId ?? null;
  const { canMark: canSavePersonalization } = usePersonalizationAccess();
  const [dismissedRecommendation, setDismissedRecommendation] = useState<{
    accountId: string | null;
    id: string;
  } | null>(null);
  const { mastery, loading: masteryLoading } = useSkillMastery();
  const skillMastery = masteryLoading ? undefined : mastery;
  const { recommendations: serverRecommendations } = useServerRecommendations();
  // The catalog walk is split from the cheap assembly so a review coming due, a
  // mission change or a profile edit does not walk every item again.
  const recommendationSignals = useMemo(
    () =>
      buildRecommendationSignals(
        catalog,
        progressStats,
        (item) => {
          const state = stateFor(item);
          return { mastered: state.mastered, completed: state.completed };
        },
        skillMastery,
      ),
    [catalog, progressStats, stateFor, skillMastery],
  );
  const clientRecommendation = useMemo(() => {
    const nextMission = missions.find((mission) => mission.itemId);
    return selectLearningRecommendation({
      // Queued ids come from the schedulable deck, so `scheduled` holds each card.
      overdueReviews: reviewQueue.map((itemId) => ({
        itemId,
        title: catalog.getItem(itemId)?.title ?? 'Scheduled review',
        dueAt: new Date(scheduled[itemId]?.due ?? Date.now()).toISOString(),
      })),
      ...recommendationSignals,
      ...(nextMission?.itemId
        ? {
            nextCore: {
              itemId: nextMission.itemId,
              title: catalog.getItem(nextMission.itemId)?.title ?? nextMission.title,
            },
          }
        : {}),
    });
  }, [catalog, missions, recommendationSignals, reviewQueue, scheduled]);
  const recommendation = useMemo(() => {
    // Same practice-lock guard the daily challenge applies. Without it the
    // page's PRIMARY call to action could open a paywalled problem, so the one
    // button the dashboard pushes hardest landed on a wall.
    const server = serverRecommendations?.find(
      (rec) => catalog.getItem(rec.itemId) && !isPracticeBlocked(rec.itemId),
    );
    if (server) {
      const item = catalog.getItem(server.itemId);
      return { ...server, title: item?.title || server.title };
    }
    if (clientRecommendation && isPracticeBlocked(clientRecommendation.itemId)) return null;
    return clientRecommendation;
  }, [catalog, serverRecommendations, clientRecommendation, isPracticeBlocked]);
  const visible =
    dismissedRecommendation?.accountId === accountId &&
    recommendation?.id === dismissedRecommendation.id
      ? null
      : recommendation;

  // Keyed on the recommendation's identity, not the object: every recompute (a
  // store write, the review queue's minute tick) rebuilds it under the same id,
  // and each re-fire minted a fresh eventId the queue cannot dedupe. `catalog`
  // stays a dependency so a thin -> live swap re-validates the item.
  const impression = heroShown && visible ? visible : null;
  const impressionId = impression?.id;
  const impressionItemId = impression?.itemId;
  const impressionPolicy = impression?.policyVersion;
  useEffect(() => {
    if (
      impressionId === undefined ||
      impressionItemId === undefined ||
      impressionPolicy === undefined
    ) {
      return;
    }
    const item = catalog.getItem(impressionItemId);
    if (!item || !canSavePersonalization) return;
    recordLearningEvent(
      recommendationEvent(
        item,
        { id: impressionId, policyVersion: impressionPolicy },
        'impression',
      ),
      { flush: false },
    );
  }, [catalog, impressionId, impressionItemId, impressionPolicy, canSavePersonalization]);

  const recordStarted = () => {
    if (!visible) return;
    const item = catalog.getItem(visible.itemId);
    if (item && canSavePersonalization)
      recordLearningEvent(recommendationEvent(item, visible, 'started'));
  };

  const dismiss = () => {
    if (!visible) return;
    track('dashboard_recommendation_action', {
      action: 'dismissed',
      context: 'recommendation',
    });
    const item = catalog.getItem(visible.itemId);
    if (item && canSavePersonalization)
      recordLearningEvent(recommendationEvent(item, visible, 'dismissed'));
    setDismissedRecommendation({ accountId, id: visible.id });
  };

  const sendFeedback = (feedback: RecommendationFeedback) => {
    if (!visible) return;
    track('dashboard_recommendation_action', {
      action: 'feedback',
      context: 'recommendation',
      feedback,
    });
    const item = catalog.getItem(visible.itemId);
    if (!item || !canSavePersonalization) return;
    recordLearningEvent({
      ...recommendationEvent(item, visible, 'feedback'),
      recommendationFeedback: feedback,
    });
  };

  return { recommendation: visible, recordStarted, dismiss, sendFeedback };
}
