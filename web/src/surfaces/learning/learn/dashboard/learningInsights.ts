import { categoryIdForItem } from '@/content/browse';
import type { Catalog } from '@/content/catalog';
import { clamp } from '@/lib/utils/clamp';
import { getInterviewCompany } from '@/content/interviewCompanies';
import { getCategoryById } from '@/content/taxonomy';
import type { Item } from '@/content/types';
import { itemUnlocked } from '@/content/unlock';
import type {
  AssessmentData,
  ProgressData,
  ReadingData,
  SrsCard,
  SrsData,
} from '@/store/persistence';
import type { TypeAlongProgressData } from '@/store/persistence/typeAlongProgress';
import {
  schedulableSrsCards,
  learningStateFor,
  type LearningStateSources,
  type LearningItemState,
} from '@/store/study';
import { nextCompanyTemplateItemId } from '@/surfaces/learning/learn/plans/data/companyPlanTemplates';
import {
  DEFAULT_LEARNING_PROFILE,
  learningProfileWithEdit,
  normalizeLearningProfile,
  type LearningGoal,
  type LearningProfile,
  type PrepWindow,
} from '@/domain/learn/learnProfile';
import { interviewBlueprint, scopedCategoryIds } from './interviewBlueprints';

export {
  DEFAULT_LEARNING_PROFILE,
  learningProfileWithEdit,
  normalizeLearningProfile,
  type LearningGoal,
  type LearningProfile,
  type PrepWindow,
};

export interface FocusArea {
  id: string;
  title: string;
  attempted: number;
  mastered: number;
  accuracy: number | null;
}

export interface LearningMission {
  id: 'review' | 'repair' | 'advance';
  eyebrow: string;
  title: string;
  detail: string;
  itemId: string | null;
  minutes: number;
}

export interface TopicJourney {
  id: string;
  title: string;
  total: number;
  completed: number;
  nextItemId: string | null;
  nextItemTitle: string | null;
}

export interface PreparationPhase {
  id: 'explore' | 'foundation' | 'patterns' | 'rehearsal' | 'sprint' | 'reset';
  label: string;
  guidance: string;
}

export interface LearningInsights {
  readiness: number;
  readinessLabel: string;
  coverage: number;
  accuracy: number | null;
  dueCount: number;
  attemptedCount: number;
  masteredCount: number;
  /** Items counted as complete — the numerator `coverage` is computed from. */
  completedCount: number;
  totalCount: number;
  strongest: FocusArea | null;
  focusAreas: FocusArea[];
  topicJourneys: TopicJourney[];
  missions: LearningMission[];
  todayMinutes: number;
  scopeLabel: string;
  phase: PreparationPhase;
  coachBrief: string;
  coachAgenda: string[];
}

function roundScore(value: number): number {
  return clamp(Math.round(value), 0, 100);
}

function readinessLabel(readiness: number): string {
  if (readiness >= 80) return 'Interview ready';
  if (readiness >= 60) return 'Building momentum';
  if (readiness >= 35) return 'Foundation in progress';
  return 'Start your signal';
}

function displayArea(id: string): string {
  return getCategoryById(id)?.title ?? 'General practice';
}

interface FocusAreaAccumulator extends FocusArea {
  correct: number;
}

/**
 * `learningStateFor` is not cheap — an FSRS lookup, statFor, assessmentFor, a
 * `toReviewCard` allocation, the type-along gate and a full spread of the Item.
 * This builder asks for the same item's state from four places: the completed
 * count, the mastered count, focus-area scoring, and the per-course journeys
 * (which re-ask through `completed` for every unlock check), so an item was
 * resolved four or more times per build across the whole catalog. Resolving it
 * once per build is what `useLearningStateResolver` already does on the
 * reactive path; nothing here mutates an Item, so this cache can live exactly
 * as long as the call and needs nothing invalidated by hand.
 */
type StateResolver = (item: Item) => LearningItemState;

export function stateResolverFor(sources: LearningStateSources): StateResolver {
  const cache = new WeakMap<Item, LearningItemState>();
  return (item) => {
    const hit = cache.get(item);
    if (hit) return hit;
    const state = learningStateFor(item, sources);
    cache.set(item, state);
    return state;
  };
}

function scoreAreas(
  catalog: Catalog,
  sources: LearningStateSources,
  stateFor: StateResolver,
  scope: ReadonlySet<string> | null,
): FocusArea[] {
  const areas = new Map<string, FocusAreaAccumulator>();
  for (const item of catalog.items) {
    if (!item.pluginId || !item.requiredForCompletion || item.curriculumRole === 'reference') {
      continue;
    }
    const id = categoryIdForItem(item.id, catalog) ?? 'general';
    if (scope && !scope.has(id)) continue;
    const current = areas.get(id) ?? {
      id,
      title: displayArea(id),
      attempted: 0,
      mastered: 0,
      accuracy: null,
      correct: 0,
    };
    const stat = sources.progress.stats?.[item.id];
    const attempted = stat?.attempts ?? 0;
    const correct = stat?.correct ?? 0;
    current.attempted += attempted;
    current.mastered += stateFor(item).mastered ? 1 : 0;
    current.correct += correct;
    current.accuracy = current.attempted > 0 ? current.correct / current.attempted : null;
    areas.set(id, current);
  }
  return [...areas.values()].map(({ correct: _correct, ...area }) => area);
}

export function daysUntilInterview(date: string, now = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!Number.isFinite(new Date(`${date}T00:00:00`).getTime())) return null;
  // Whole calendar days, counted between UTC midnights. Local midnights are not
  // 24 hours apart across a clock change (169 hours for a week when the clocks
  // go back), and rounding that up counted an extra day. Today is the viewer's
  // own calendar date; the interview date has no zone at all.
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const target = Date.UTC(year, month - 1, day);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86_400_000);
}

export function preparationPhase(date: string, now = new Date()): PreparationPhase {
  const days = daysUntilInterview(date, now);
  if (days == null) {
    return {
      id: 'explore',
      label: 'Explore and diagnose',
      guidance: 'Set an interview date when you want the hub to pace the work.',
    };
  }
  if (days < 0) {
    return {
      id: 'reset',
      label: 'Reflect and reset',
      guidance: 'Capture what happened, keep the useful evidence, and set the next target.',
    };
  }
  if (days <= 7) {
    return {
      id: 'sprint',
      label: 'Interview sprint',
      guidance: 'Favor recall, repair, and realistic rehearsal over broad new material.',
    };
  }
  if (days <= 21) {
    return {
      id: 'rehearsal',
      label: 'Rehearse under pressure',
      guidance: 'Mix timed attempts, explanation practice, and targeted repair.',
    };
  }
  if (days <= 42) {
    return {
      id: 'patterns',
      label: 'Build pattern fluency',
      guidance: 'Connect concepts to recognizable problem shapes and tradeoffs.',
    };
  }
  return {
    id: 'foundation',
    label: 'Build the foundation',
    guidance: 'Grow coverage steadily while making recall a daily habit.',
  };
}

function itemMinutes(catalog: Catalog, itemId: string | null, fallback: number): number {
  const estimate = itemId ? catalog.getItem(itemId)?.estimatedMinutes : null;
  return Math.max(5, Math.min(45, Math.round((estimate ?? fallback) / 5) * 5));
}

function fitMissionsToBudget(missions: LearningMission[], dailyMinutes: number): LearningMission[] {
  const unique = missions.filter(
    (mission, index) =>
      mission.itemId == null ||
      missions.findIndex((candidate) => candidate.itemId === mission.itemId) === index,
  );
  const selected: LearningMission[] = [];
  let used = 0;
  for (const mission of unique) {
    if (selected.length === 0) {
      const first = { ...mission, minutes: Math.min(mission.minutes, dailyMinutes) };
      selected.push(first);
      used = first.minutes;
      continue;
    }
    if (used + mission.minutes > dailyMinutes) continue;
    selected.push(mission);
    used += mission.minutes;
  }
  return selected.length > 0 ? selected : unique.slice(0, 1);
}

/**
 * The brief's "next action" line.
 *
 * Exported because the dashboard must rebuild it from the missions it actually
 * SHOWS: a locked account has the review mission stripped downstream, and a
 * brief built from the raw list would quote a due count that account is not
 * allowed to see.
 */
export function coachNextActionLine(mission: LearningMission | undefined): string {
  return mission
    ? `Assign “${mission.title}” as the next ${mission.minutes}-minute action.`
    : 'Choose one bounded practice action and set the check-in date.';
}

export function buildLearningInsights({
  catalog,
  progress,
  readings,
  assessments,
  srs,
  typeAlong,
  weekDone,
  weeklyGoal,
  profile = DEFAULT_LEARNING_PROFILE,
  now = Date.now(),
  scheduled,
  stateFor: sharedStateFor,
  reviewAllowed = true,
}: {
  catalog: Catalog;
  progress: ProgressData;
  readings: ReadingData;
  assessments: AssessmentData;
  srs: SrsData;
  typeAlong?: TypeAlongProgressData;
  weekDone: number;
  weeklyGoal: number;
  // Partial: this builder normalizes what it is handed, so a caller (or an
  // older client's stored blob) may omit fields a newer profile carries.
  profile?: Partial<LearningProfile>;
  now?: number;
  /** Precomputed deck from the dashboard seam — skips a second catalog walk. */
  scheduled?: Record<string, SrsCard>;
  /**
   * A `stateResolverFor` the caller built over these same sources, so the
   * dashboard's other state reads share this build's cache.
   */
  stateFor?: StateResolver;
  /**
   * False when this viewer may not see spaced review. The review mission is
   * then never a candidate: dropping it after the daily budget was spent on it
   * left the missions it had crowded out gone too — often every one.
   */
  reviewAllowed?: boolean;
}): LearningInsights {
  const sources: LearningStateSources = {
    progress,
    readings,
    assessments,
    srs,
    ...(typeAlong != null ? { typeAlong } : {}),
  };
  const stateFor = sharedStateFor ?? stateResolverFor(sources);
  const activeProfile = normalizeLearningProfile(profile);
  const scope = scopedCategoryIds(activeProfile.roleFocus, activeProfile.experienceLevel);
  const inScope = (itemId: string): boolean => {
    if (!scope) return true;
    const categoryId = categoryIdForItem(itemId, catalog);
    return categoryId != null && scope.has(categoryId);
  };
  const trackable = catalog.items.filter(
    (item) =>
      inScope(item.id) &&
      item.requiredForCompletion &&
      item.curriculumRole !== 'reference' &&
      (item.pluginId != null || item.kind === 'reading' || item.kind === 'quiz'),
  );
  // One walk of the trackable set for all five totals. It used to be five —
  // a map, three filters and two reduces over the same ~400 items, two of them
  // resolving learning state per item.
  let attemptedCount = 0;
  let completedCount = 0;
  let masteredCount = 0;
  let attempts = 0;
  let correct = 0;
  for (const item of trackable) {
    const state = stateFor(item);
    if (state.completed) completedCount += 1;
    if (state.mastered) masteredCount += 1;
    if (!item.pluginId) continue;
    const stat = progress.stats?.[item.id];
    if (!stat) continue;
    if ((stat.attempts ?? 0) > 0) attemptedCount += 1;
    attempts += stat.attempts ?? 0;
    correct += stat.correct ?? 0;
  }
  const accuracy = attempts > 0 ? correct / attempts : null;
  const coverage = trackable.length > 0 ? completedCount / trackable.length : 0;
  const dueCards = Object.values(scheduled ?? schedulableSrsCards(srs.cards, catalog))
    .filter((card) => card.due <= now)
    .sort((a, b) => a.due - b.due);
  const areas = scoreAreas(catalog, sources, stateFor, scope);
  const rankedAreas = [...areas].sort((a, b) => {
    const aScore = a.accuracy ?? -1;
    const bScore = b.accuracy ?? -1;
    return aScore - bScore || a.mastered - b.mastered || a.title.localeCompare(b.title);
  });
  const focusAreas = rankedAreas.filter((area) => area.attempted > 0).slice(0, 3);
  const bestArea =
    [...areas]
      .filter((area) => area.attempted > 0)
      .sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0) || b.mastered - a.mastered)[0] ?? null;
  // A single attempted area is both the weakest and the strongest. Reported as
  // such, the coach brief called one topic "the clearest intervention point" and
  // "the most reliable strength" in the same sentence, and the board's Signal
  // list showed it as both a weak spot and the Anchor. No anchor is better than
  // a self-contradicting one.
  // All THREE focus areas render as weak spots, so the anchor must differ from
  // every one of them. Comparing only `focusAreas[0]` still let the board list
  // one topic as both a weak spot and the Anchor.
  const focusIds = new Set(focusAreas.map((area) => area.id));
  const strongest = bestArea && focusIds.has(bestArea.id) ? null : bestArea;
  const completed = (itemId: string): boolean => {
    const item = catalog.getItem(itemId);
    return item ? stateFor(item).completed : false;
  };
  // A course is scoped by its problems, then counted whole. Lessons and
  // checkpoints have no browse category, so scoping them item by item dropped
  // every one of them from a focused learner's courses, and a course read
  // "complete" on its problems alone while the map and the certificate disagreed.
  const courseInScope = (courseItems: readonly Item[]): boolean =>
    !scope || courseItems.some((item) => item.pluginId != null && inScope(item.id));
  const topicJourneys = catalog.courses
    .map((course) => {
      const courseItems = course.topics.flatMap((topic) => topic.items);
      const inScopeCourse = courseInScope(courseItems);
      const items = courseItems.filter(
        (item) =>
          inScopeCourse &&
          item.requiredForCompletion &&
          item.curriculumRole !== 'reference' &&
          (item.pluginId || item.kind === 'reading' || item.kind === 'quiz'),
      );
      const completedCount = items.filter((item) => completed(item.id)).length;
      const next =
        items.find((item) => !completed(item.id) && itemUnlocked(item.id, completed)) ??
        items.find((item) => !completed(item.id));
      return {
        id: course.id,
        title: course.title,
        total: items.length,
        completed: completedCount,
        nextItemId: next?.id ?? null,
        nextItemTitle: next?.title ?? null,
      };
    })
    .filter((course) => course.total > 0)
    .sort((a, b) => {
      const aState = a.completed > 0 && a.completed < a.total ? 0 : a.completed === a.total ? 2 : 1;
      const bState = b.completed > 0 && b.completed < b.total ? 0 : b.completed === b.total ? 2 : 1;
      return (
        aState - bState ||
        b.completed / b.total - a.completed / a.total ||
        a.title.localeCompare(b.title)
      );
    });
  const nextTopic = topicJourneys.find((topic) => topic.nextItemId);
  const availableItems = trackable.filter(
    (item) => !completed(item.id) && itemUnlocked(item.id, completed),
  );
  // The journey counts its course whole, so its next step can be a lesson or a
  // problem that per-item scoping leaves out of `availableItems`. Take it from
  // the journey whenever it is open, or the mission named an unrelated problem
  // while the coach brief named the lesson.
  const journeyNext = nextTopic?.nextItemId ? catalog.getItem(nextTopic.nextItemId) : undefined;
  const nextItem =
    (journeyNext && !completed(journeyNext.id) && itemUnlocked(journeyNext.id, completed)
      ? journeyNext
      : undefined) ??
    availableItems.find((item) => item.id === nextTopic?.nextItemId) ??
    availableItems[0];
  const nextAvailable = (excluded: ReadonlySet<string>) =>
    availableItems.find((item) => !excluded.has(item.id));
  const recentMistake = progress.mistakes.find(
    (mistake) => inScope(mistake.problemId) && catalog.getItem(mistake.problemId)?.pluginId,
  );
  const cadence = weeklyGoal > 0 ? Math.min(1, weekDone / weeklyGoal) : 0;
  const accuracyScore = accuracy == null ? 0 : accuracy;
  const readiness = roundScore(coverage * 45 + accuracyScore * 35 + cadence * 20);
  const reviewItemId = reviewAllowed
    ? (dueCards.find((card) => inScope(card.problemId))?.problemId ??
      dueCards[0]?.problemId ??
      nextItem?.id ??
      null)
    : null;
  const repairItemId =
    recentMistake?.problemId ??
    nextAvailable(new Set(reviewItemId ? [reviewItemId] : []))?.id ??
    null;
  const reservedIds = new Set(
    [reviewItemId, repairItemId].filter((id): id is string => id != null),
  );
  const companyAdvanceId = nextCompanyTemplateItemId(
    activeProfile.targetCompanyId,
    completed,
    reservedIds,
  );
  const advanceItemId = companyAdvanceId ?? nextAvailable(reservedIds)?.id;
  const reviewItemTitle = reviewItemId ? catalog.getItem(reviewItemId)?.title : null;
  const repairItemTitle = repairItemId ? catalog.getItem(repairItemId)?.title : null;
  const advanceItemTitle = advanceItemId ? catalog.getItem(advanceItemId)?.title : null;
  const missionCandidates: LearningMission[] = [
    {
      id: 'review',
      eyebrow: dueCards.length ? 'Memory repair' : 'Retention check',
      title: dueCards.length
        ? `Review ${dueCards.length} due card${dueCards.length === 1 ? '' : 's'}`
        : reviewItemTitle
          ? `Begin with ${reviewItemTitle}`
          : 'Keep recall fresh',
      detail: dueCards.length
        ? 'Start with the card most overdue.'
        : 'Start with the next clear concept in your learning path.',
      itemId: reviewItemId,
      minutes: dueCards.length
        ? Math.max(5, Math.min(15, dueCards.length * 5))
        : itemMinutes(catalog, reviewItemId, 10),
    },
    {
      id: 'repair',
      eyebrow: recentMistake ? 'Turn feedback into skill' : 'Deliberate practice',
      title: recentMistake
        ? `Repair ${recentMistake.problemTitle}`
        : focusAreas[0]
          ? `Strengthen ${focusAreas[0].title}`
          : repairItemTitle
            ? `Practice ${repairItemTitle}`
            : 'Name your first weak spot',
      detail: recentMistake
        ? recentMistake.prompt
        : 'Walk the pattern visually, then solve it without hints.',
      itemId: repairItemId,
      minutes: itemMinutes(catalog, repairItemId, 15),
    },
    {
      id: 'advance',
      eyebrow: 'Build range',
      title: advanceItemTitle
        ? `Advance with ${advanceItemTitle}`
        : 'Consolidate your completed set',
      detail: advanceItemTitle
        ? 'Learn the pattern visually, then solve it without hints.'
        : 'Use a mock session to test recall under pressure.',
      itemId: advanceItemId ?? availableItems[0]?.id ?? null,
      minutes: itemMinutes(catalog, advanceItemId ?? availableItems[0]?.id ?? null, 15),
    },
  ];
  const missions = fitMissionsToBudget(
    reviewAllowed
      ? missionCandidates
      : missionCandidates.filter((mission) => mission.id !== 'review'),
    activeProfile.dailyMinutes,
  );
  const todayMinutes = missions.reduce((sum, mission) => sum + mission.minutes, 0);
  const phase = preparationPhase(activeProfile.interviewDate, new Date(now));
  const blueprint = interviewBlueprint(activeProfile.roleFocus);
  const levelLabel =
    activeProfile.experienceLevel === 'early'
      ? 'Early career'
      : activeProfile.experienceLevel === 'senior'
        ? 'Senior / staff'
        : 'Mid-level';
  const companyName = getInterviewCompany(activeProfile.targetCompanyId)?.name;
  const scopeLabel = `${companyName ?? blueprint.label} · ${levelLabel}`;
  // Lowercasing a bullet-separated label dropped it mid-sentence as
  // "this arrays · beginner path". Read it as the proper name it is.
  const scopePhrase = scopeLabel;
  const weakLabel = focusAreas[0]?.title;
  const strengthLabel = strongest?.title;
  const coachBrief = weakLabel
    ? `Coach focus: ${weakLabel} is the clearest intervention point on the ${scopePhrase} path. Pair one visual pass with a no-hint recall attempt, then retest before adding new material.${topicJourneys[0]?.nextItemTitle ? ` The next topic step is ${topicJourneys[0].nextItemTitle}.` : ''}${strengthLabel ? ` ${strengthLabel} is the most reliable strength to use as a confidence anchor.` : ''}`
    : `Coach focus: collect two or three attempts on the ${scopePhrase} path first. The hub will then separate coverage, accuracy, and retention into an actionable intervention.${topicJourneys[0]?.nextItemTitle ? ` Start with ${topicJourneys[0].nextItemTitle} in ${topicJourneys[0].title}.` : ''}`;
  const coachAgenda = [
    weakLabel
      ? `Diagnose the learner's reasoning in ${weakLabel}; record one concrete evidence point.`
      : `Run a short diagnostic in ${topicJourneys[0]?.title ?? 'a foundational topic'}.`,
    `Rehearse one ${phase.id === 'sprint' ? 'interview-style' : 'no-hint'} explanation and agree on the success signal.`,
    coachNextActionLine(missions[0]),
  ];

  return {
    readiness,
    readinessLabel: readinessLabel(readiness),
    coverage,
    accuracy,
    dueCount: dueCards.length,
    attemptedCount,
    masteredCount,
    completedCount,
    totalCount: trackable.length,
    strongest,
    focusAreas,
    topicJourneys,
    missions,
    todayMinutes,
    scopeLabel,
    phase,
    coachBrief,
    coachAgenda,
  };
}
