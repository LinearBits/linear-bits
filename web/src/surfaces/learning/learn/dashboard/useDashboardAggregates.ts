import { useMemo } from 'react';
import type { Catalog } from '@/content/catalog';
import type { SrsCard, SrsData } from '@/store/persistence';
import { schedulableSrsCards, useMinuteTick } from '@/store/study';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import {
  dueByCourseFromOwners,
  dueCourseOwners,
  roomLightsFromDue,
  sortedDueTimes,
} from './city/learnCityDistricts';
import { reviewForecast, type ReviewForecast } from './progressSignals';
import type { TopicJourney } from './learningInsights';

/**
 * Every review reading the page is allowed to state. Present ONLY when the
 * memorization entitlement has resolved AND the learner has it: while the
 * answer is outstanding, or once it comes back locked, the object is absent
 * and there is simply no due-derived number in existence to leak.
 */
export interface DashboardDue {
  /** Schedulable cards in the deck — the denominator, not a due count. */
  cardCount: number;
  /** Cards due by end of day / tomorrow / this week. */
  forecast: ReviewForecast;
  /** The 0–4 light ladder per room, capped for the strip. */
  lights: number[];
}

export interface DashboardAggregates {
  /** The entitlement answer, forwarded so widgets need not re-ask. */
  memorization: { resolved: boolean; allowed: boolean };
  /** Absent unless resolved AND allowed. */
  due: DashboardDue | null;
  /** Reviews due per course for the district map; `{}` unless entitled. */
  cityDue: Record<string, number>;
  /**
   * Whether any surface may state a review count. `cityDue` is `{}` for a
   * withheld account, so a stat gated only on `resolved` would tell a locked
   * learner "0 need review" — a fact the page was never allowed to check.
   */
  reviewCountsVisible: boolean;
  litDistricts: number;
  fadingDistricts: number;
}

const ROOM_STRIP_LIMIT = 48;
const NO_DUE: Record<string, number> = {};

/**
 * The dashboard's one aggregation seam.
 *
 * The point is not deduplication for its own sake: it puts the three-state
 * memorization gate at the DATA seam, so `schedulableSrsCards`,
 * `reviewForecast`, `roomLights` and `dueByCourse` are never even CALLED while
 * the entitlement is unresolved or withheld. A gate applied at the render
 * layer can only zero a number that was already computed; this one means the
 * number never exists.
 */
export function useDashboardAggregates({
  catalog,
  srs,
  topicJourneys,
  scheduled: scheduledProp,
}: {
  catalog: Catalog;
  srs: SrsData;
  topicJourneys: readonly TopicJourney[];
  /** Same deck the insights builder already walked. Ignored while withheld. */
  scheduled?: Record<string, SrsCard>;
}): DashboardAggregates {
  const memorization = useMemorizationEntitlement();
  // Same clock as useDueCount so day boundaries roll past midnight.
  const minute = useMinuteTick();
  const entitled = memorization.resolved && memorization.allowed;

  // Due numbers stay absent while withheld — we do not call schedulableSrsCards
  // and we do not read a parent-computed deck either.
  const scheduled = useMemo(() => {
    if (!entitled) return null;
    return scheduledProp ?? schedulableSrsCards(srs.cards, catalog);
  }, [catalog, entitled, scheduledProp, srs]);

  // The deck-only work — sorting every due time and resolving every card's
  // course through the catalog — happens once per deck. The minute tick below
  // then only re-buckets against the new "now"; it used to redo both passes.
  const dueIndex = useMemo(
    () =>
      scheduled
        ? { sortedDue: sortedDueTimes(scheduled), owners: dueCourseOwners(scheduled, catalog) }
        : null,
    [scheduled, catalog],
  );

  const due = useMemo<DashboardDue | null>(() => {
    if (!scheduled || !dueIndex) return null;
    const now = new Date(Math.max(Date.now(), minute * 60_000));
    return {
      cardCount: Object.keys(scheduled).length,
      forecast: reviewForecast(scheduled, now),
      lights: roomLightsFromDue(dueIndex.sortedDue, now).slice(0, ROOM_STRIP_LIMIT),
    };
  }, [scheduled, dueIndex, minute]);

  const cityDue = useMemo(() => {
    if (!dueIndex) return NO_DUE;
    return dueByCourseFromOwners(dueIndex.owners, Math.max(Date.now(), minute * 60_000));
  }, [dueIndex, minute]);

  const districts = useMemo(() => {
    let lit = 0;
    let fading = 0;
    // Counted from progress, not districtState: that display state ranks
    // 'fading' over 'mastered', so a finished course with a review due fell out
    // of "complete" (and only for learners who can see reviews).
    for (const journey of topicJourneys) {
      if (journey.total > 0 && journey.completed >= journey.total) lit += 1;
      if ((cityDue[journey.id] ?? 0) > 0) fading += 1;
    }
    return { lit, fading };
  }, [topicJourneys, cityDue]);

  return {
    memorization: { resolved: memorization.resolved, allowed: memorization.allowed },
    due,
    cityDue,
    reviewCountsVisible: entitled,
    litDistricts: districts.lit,
    fadingDistricts: districts.fading,
  };
}
