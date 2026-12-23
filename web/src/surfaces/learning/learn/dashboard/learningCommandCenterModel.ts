import { CalendarDaysIcon, HistoryIcon, RotateCcwIcon, RocketIcon, WrenchIcon } from 'lucide-react';
import type { LearningRecommendation } from '@linearbits/shared/api/learningContracts';
import type { Catalog } from '@/content/catalog';
import { isMicroCodingCourseId } from '@/content/microCodingCourses';
import type { Item } from '@/content/types';
import type { LockHold } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import type { ActiveReview } from '@/store/study/reviewSession';
import type { CityGuideBadge } from './city/learnCityDistricts';
import type { RunQueueLeg, RunQueueStep } from './DashboardRunQueue';
import type { LearningInsights, LearningMission, TopicJourney } from './learningInsights';
import { countLabel } from '@/lib/utils/plural';

const MISSION_TYPE_ICON: Record<LearningMission['id'], typeof RotateCcwIcon> = {
  review: RotateCcwIcon,
  repair: WrenchIcon,
  advance: RocketIcon,
};

interface CourseJourney {
  id: string;
  title: string;
  completed: number;
  total: number;
  nextItemId?: string;
}

type IsCompleted = (item: Item) => boolean;

/**
 * The missions the page actually shows. Locked out, the review mission slot is
 * vacated (the board upsell stands in) — repair/advance missions still guide
 * the next item. A run in progress turns the review slot into its continuation.
 */
export function visibleMissions(
  missions: LearningMission[],
  catalog: Catalog,
  activeReview: ActiveReview | null,
  reviewAllowed: boolean,
): LearningMission[] {
  if (!reviewAllowed) return missions.filter((mission) => mission.id !== 'review');
  if (!activeReview) return missions;
  const remaining = activeReview.total - activeReview.done;
  const nextTitle = catalog.getItem(activeReview.currentId)?.title;
  return missions.map((mission) =>
    mission.id === 'review'
      ? {
          ...mission,
          title: `Continue review · ${countLabel(remaining, 'card')} left`,
          detail: nextTitle ? `Next up: ${nextTitle}` : mission.detail,
          itemId: activeReview.currentId,
        }
      : mission,
  );
}

/**
 * A census is a summary of what you have, not a list of what you lack: each
 * clause is DROPPED when empty rather than printed as "0 x".
 */
export function censusLine(clauses: string[]): string {
  return clauses.filter(Boolean).join(' · ');
}

/** Micro-coding courses as journeys, reference items excluded from the count. */
export function featuredCourseJourneys(catalog: Catalog, isCompleted: IsCompleted) {
  return catalog.courses
    .filter((course) => isMicroCodingCourseId(course.id))
    .map((course): CourseJourney => {
      const items = course.topics
        .flatMap((topic) => topic.items)
        .filter((item) => item.curriculumRole !== 'reference');
      const nextItem = items.find((item) => !isCompleted(item));
      return {
        id: course.id,
        title: course.title,
        completed: items.filter(isCompleted).length,
        total: items.length,
        ...(nextItem ? { nextItemId: nextItem.id } : {}),
      };
    });
}

export function coachBriefText(
  insights: Pick<LearningInsights, 'scopeLabel' | 'phase' | 'coachBrief' | 'coachAgenda'>,
  missions: LearningMission[],
): string {
  return [
    'My Learning 1:1 brief',
    `Path: ${insights.scopeLabel}`,
    `Phase: ${insights.phase.label}`,
    '',
    insights.coachBrief,
    '',
    'Agenda',
    ...insights.coachAgenda.map((item, index) => `${index + 1}. ${item}`),
    '',
    'Today',
    ...missions.map((mission) => `- ${mission.title} (${mission.minutes} min)`),
  ].join('\n');
}

/**
 * The CTA's mission when no recommendation backs it: the first one whose item
 * is open to practice. Without that filter the primary button on the dashboard
 * opened a locked problem.
 */
export function firstOpenMission(
  missions: LearningMission[],
  isPracticeBlocked: (itemId: string) => boolean,
): LearningMission | undefined {
  return (
    missions.find((mission) => mission.itemId && !isPracticeBlocked(mission.itemId)) ??
    missions.find((mission) => !mission.itemId) ??
    missions[0]
  );
}

export function primaryCtaLabel(input: {
  lockHold: LockHold;
  locked: boolean;
  recommended: boolean;
  variant: string;
  continuesReview: boolean;
}): string {
  if (input.lockHold === 'pending') return 'Checking your plan…';
  if (input.lockHold === 'unconfirmed') return 'Plan could not be confirmed';
  if (input.locked) return 'Unlock to start';
  if (input.recommended) {
    return input.variant === 'focused' ? 'Start focused practice' : 'Start recommended';
  }
  return input.continuesReview ? 'Continue review' : 'Start today’s focus';
}

/** The recommendation-feedback event the queue records for a hero action. */
export function recommendationEvent(
  item: Item,
  recommendation: Pick<LearningRecommendation, 'id' | 'policyVersion'>,
  action: 'impression' | 'started' | 'dismissed' | 'feedback',
) {
  return {
    itemId: item.id,
    skillIds: item.skillIds,
    source: 'recommendation' as const,
    contentVersion: item.contentVersion,
    correct: false,
    recommendationId: recommendation.id,
    recommendationAction: action,
    policyVersion: recommendation.policyVersion,
  };
}

export interface RunQueueInput {
  catalog: Catalog;
  lastItem: Item | undefined;
  daily: { itemId?: string | undefined; streak: number; completedToday: boolean };
  dailyItem: Item | undefined;
  withheldDailyItem: Item | undefined;
  missions: LearningMission[];
  dueCount: number;
  activeReview: ActiveReview | null;
  reviewAllowed: boolean;
  lockHold: LockHold;
  isPracticeBlocked: (itemId: string) => boolean;
  isCompleted: IsCompleted;
  guideFor: (itemId: string | null | undefined) => CityGuideBadge | undefined;
  onOpenProblem: (id: string) => void;
  onOpenDaily: (itemId: string) => void;
  onStartMission: (mission: LearningMission) => void;
  onRefreshPlan: () => void;
}

function dailyDetail(input: RunQueueInput): string {
  const { daily, dailyItem, withheldDailyItem, lockHold } = input;
  if (!dailyItem && withheldDailyItem) {
    if (lockHold === 'pending') return 'Checking your plan…';
    if (lockHold === 'unconfirmed') {
      return 'We could not confirm your plan just now. Nothing was charged.';
    }
    return 'Not open to you yet — unlock it to start a streak.';
  }
  return daily.streak > 0
    ? `${countLabel(daily.streak, 'day')} in a row.`
    : 'Finish today’s challenge to start a streak.';
}

function dailyCta(input: RunQueueInput): RunQueueStep['cta'] {
  const { daily, dailyItem, withheldDailyItem, lockHold } = input;
  if (daily.itemId && dailyItem) {
    const dailyId = daily.itemId;
    return {
      label: daily.completedToday ? 'Revisit' : 'Start',
      onClick: () => input.onOpenDaily(dailyId),
    };
  }
  if (!withheldDailyItem) return null;
  if (lockHold) {
    return {
      label: lockHold === 'pending' ? 'Checking…' : 'Check again',
      onClick: () => {
        if (lockHold === 'unconfirmed') input.onRefreshPlan();
      },
    };
  }
  // Routed through the central problem-open wall, which shows the standard
  // upgrade dialog or sign-in gate for the real reason.
  return { label: 'Unlock', onClick: () => input.onOpenProblem(withheldDailyItem.id) };
}

/** Resume, the daily challenge, then one step per mission. */
export function buildRunQueueSteps(input: RunQueueInput): RunQueueStep[] {
  const { catalog, lastItem, daily, dailyItem, withheldDailyItem, dueCount, activeReview } = input;
  // A step earns a guide chip when its item sits in a mapped district;
  // `exactOptionalPropertyTypes` wants the property absent, not undefined.
  const guideProps = (itemId: string | null | undefined) => {
    const badge = input.guideFor(itemId);
    return badge ? { guide: badge } : {};
  };
  const steps: RunQueueStep[] = [];
  if (lastItem && !input.isPracticeBlocked(lastItem.id)) {
    steps.push({
      id: 'resume',
      itemId: lastItem.id,
      icon: HistoryIcon,
      eyebrow: 'Resume',
      ...guideProps(lastItem.id),
      title: lastItem.title,
      detail: 'Where you left off.',
      ...(input.isCompleted(lastItem) ? { done: true } : {}),
      cta: { label: 'Continue', onClick: () => input.onOpenProblem(lastItem.id) },
    });
  }
  const shownDaily = dailyItem ?? withheldDailyItem;
  steps.push({
    id: 'daily',
    ...(shownDaily ? { itemId: shownDaily.id } : {}),
    icon: CalendarDaysIcon,
    eyebrow: 'Daily challenge',
    ...guideProps(daily.itemId),
    title: shownDaily?.title ?? 'No challenge available yet',
    detail: dailyDetail(input),
    ...(daily.completedToday ? { done: true } : {}),
    ...(!daily.itemId || !dailyItem ? { locked: true } : {}),
    cta: dailyCta(input),
  });
  for (const mission of input.missions) {
    const missionItem = mission.itemId ? catalog.getItem(mission.itemId) : undefined;
    // With nothing due the review slot points at the next unseen item, and is
    // done when that item is, not because the (empty) queue is clear.
    const reviewStandsIn =
      mission.id === 'review' && dueCount === 0 && !activeReview && missionItem;
    const missionDone =
      mission.id === 'review' && !reviewStandsIn
        ? input.reviewAllowed && dueCount === 0 && !activeReview
        : missionItem
          ? input.isCompleted(missionItem)
          : false;
    steps.push({
      id: `mission-${mission.id}`,
      ...(missionItem ? { itemId: missionItem.id } : {}),
      icon: MISSION_TYPE_ICON[mission.id],
      eyebrow: mission.eyebrow,
      ...guideProps(mission.itemId),
      title: mission.title,
      detail: mission.detail,
      minutes: mission.minutes,
      ...(missionDone ? { done: true } : {}),
      ...(mission.itemId ? {} : { locked: true }),
      cta: mission.itemId ? { label: 'Start', onClick: () => input.onStartMission(mission) } : null,
    });
  }
  return steps;
}

/** The first unfinished topic, then a featured course that is not the same journey. */
export function buildRunQueueLegs(input: {
  topicJourneys: TopicJourney[];
  courses: CourseJourney[];
  isPracticeBlocked: (itemId: string) => boolean;
  onOpenProblem: (id: string) => void;
  onEnterMap: (courseId?: string) => void;
}): RunQueueLeg[] {
  const continueTo = (itemId: string | null | undefined) =>
    itemId && !input.isPracticeBlocked(itemId)
      ? { onContinue: () => input.onOpenProblem(itemId) }
      : {};
  const legs: RunQueueLeg[] = [];
  const topicLeg = input.topicJourneys.find((topic) => topic.completed < topic.total);
  if (topicLeg) {
    legs.push({
      id: topicLeg.id,
      kind: 'topic',
      title: topicLeg.title,
      completed: topicLeg.completed,
      total: topicLeg.total,
      ...(topicLeg.nextItemTitle ? { nextItemTitle: topicLeg.nextItemTitle } : {}),
      ...continueTo(topicLeg.nextItemId),
      onMap: () => input.onEnterMap(topicLeg.id),
    });
  }
  const courseLeg = input.courses.find(
    (course) => course.id !== topicLeg?.id && course.completed < course.total,
  );
  if (courseLeg) {
    legs.push({
      id: courseLeg.id,
      kind: 'course',
      title: courseLeg.title,
      completed: courseLeg.completed,
      total: courseLeg.total,
      ...continueTo(courseLeg.nextItemId),
      onMap: () => input.onEnterMap(courseLeg.id),
    });
  }
  return legs;
}
