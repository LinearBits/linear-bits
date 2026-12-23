import { useMemo } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { planWalledBy } from '@/content/catalogLock';
import { buildProblemUnlockGraph, getUnmetPrerequisites, isItemUnlocked } from '@/content/taxonomy';
import { statFor, useProgressStats, useSrsData } from '@/store/persistence';
import {
  canonicalSrsCards,
  proficiencyOf,
  toReviewCard,
  useLearningStateResolver,
  useMinuteTick,
} from '@/store/study';
import { useLockHold } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { selectNextUp } from '@/domain/learn/selectNextUp';

/** Bridge the persistence stores into the pure graph builders' inputs. */
export function useMapGraphInputs(): GraphInputs {
  const { catalog } = useCatalog();
  const stats = useProgressStats();
  const srs = useSrsData();
  const learningStateFor = useLearningStateResolver();
  const { allowed: memorizationAllowed } = useMemorizationEntitlement();
  // Shared paywall verdict so the map matches every other list surface
  // (MobileBrowse): static-catalog guests still get the sign-in affordance and
  // signed-in viewers out-rank stale painted hints.
  const lockVerdict = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const { activeItemId, problemFocused } = useWorkspaceNavigation();
  const minute = useMinuteTick();

  return useMemo(() => {
    const now = Math.max(Date.now(), minute * 60_000);
    const cards = canonicalSrsCards(srs.cards, catalog);
    const progress = { stats };
    const stateFor = (id: string) => {
      const item = catalog.getItem(id);
      return item ? learningStateFor(item) : null;
    };
    const isComplete = (id: string): boolean => stateFor(id)?.completed ?? false;
    const isMastered = (id: string): boolean => stateFor(id)?.mastered ?? false;
    // The resolver's verdict, as the Library reads it: a read lesson or a
    // failed checkpoint is started work, not just a problem with attempts.
    const attempted = (id: string): boolean => stateFor(id)?.attempted ?? false;
    const cardFor = (id: string) => cards[id];
    // Due badges are the memorization READ product; mastery/proficiency stay
    // free (their review-card inputs keep accruing from grading writes).
    const reviewDue = (id: string): boolean => {
      if (!memorizationAllowed) return false;
      const card = cardFor(id);
      return !!card && card.due <= now;
    };
    const proficiency = (id: string): number =>
      proficiencyOf(toReviewCard(cardFor(id)), statFor(progress, id), now);
    const unlockGraph = buildProblemUnlockGraph(catalog.items, (id) => catalog.getItem(id)?.id);
    const unlocked = (id: string): boolean =>
      isItemUnlocked(catalog.getItem(id)?.id ?? id, unlockGraph, isComplete);
    const blockedBy = (id: string): string[] =>
      getUnmetPrerequisites(catalog.getItem(id)?.id ?? id, unlockGraph, isComplete);
    const nextUp = selectNextUp(catalog.items, {
      isComplete,
      unlocked,
      planWalled: planWalledBy(lockVerdict),
    });
    return {
      isComplete,
      isMastered,
      attempted,
      reviewDue,
      proficiency,
      unlocked,
      unmetPrereqs: blockedBy,
      lockVerdict,
      activeItemId: problemFocused ? activeItemId : null,
      nextUpItemId: nextUp?.id ?? null,
      lockHold,
    };
  }, [
    catalog,
    stats,
    srs,
    learningStateFor,
    memorizationAllowed,
    lockVerdict,
    lockHold,
    activeItemId,
    problemFocused,
    minute,
  ]);
}
