/**
 * Store-side adapters binding the pure learning domain (`@/domain/learn`) to
 * the persistence stores. Shell surfaces consume these hooks instead of
 * reaching into `@/store/persistence` directly.
 */

import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useCatalog } from '@/content/catalogLive';
import type { Item } from '@/content/types';
import {
  logMistake,
  recordAttempt,
  setMastered,
  statFor,
  useProgressStats,
} from '@/store/persistence/progress';
import { scheduleReview, useSrsData, type SrsCard } from '@/store/persistence/srs';
import { readFor, useReadings, type ReadingData } from '@/store/persistence/reading';
import {
  assessmentFor,
  isRecallProblemCompleted,
  useAssessments,
  type AssessmentData,
} from '@/store/persistence/assessments';
import type { ProgressData } from '@/store/persistence/progress';
import type { SrsData } from '@/store/persistence/srs';
import type { MasteryPort, ProgressPort, ReviewCard, SchedulerPort } from '@/domain/learn/ports';
import { bandOf, proficiencyOf } from '@/domain/learn/mastery';
import { dueCount, reviewQueue } from '@/domain/learn/reviewQueue';
import { resolveLearningState, type LearningItemState } from '@/domain/learn/completion';
import {
  bestTypeAlongProgress,
  typeAlongProgressSnapshot,
  useTypeAlongProgressSelector,
  type TypeAlongProgressData,
} from '@/store/persistence/typeAlongProgress';
import { canonicalSrsCards, schedulableSrsCards } from './reviewCatalog';
import { useMemorizationAllowed } from './memorizationGate';

// The only two domain symbols anything actually reaches through this module.
// The rest of the pass-through block that used to sit here re-exported 15 more
// that every consumer already imported straight from `@/domain/learn/*`.
export { proficiencyOf } from '@/domain/learn/mastery';
export type { LearningItemState } from '@/domain/learn/completion';

export { canonicalSrsCards, schedulableSrsCards } from './reviewCatalog';

/** Dual-key SRS lookup: catalog item id first, then optional legacy plugin id. */
export function cardFor(
  id: string,
  pluginId: string | undefined,
  cards: Record<string, SrsCard>,
): SrsCard | undefined {
  return cards[id] ?? (pluginId ? cards[pluginId] : undefined);
}

/** Persistence `SrsCard` → domain `ReviewCard` (stability/last lifted from the FSRS blob). */
export function toReviewCard(card: SrsCard | undefined): ReviewCard | undefined {
  if (!card) return undefined;
  const last = card.fsrs?.last_review ? new Date(card.fsrs.last_review).getTime() : 0;
  return {
    due: card.due,
    // Match planRepository: legacy cards without an fsrs blob still carry intervalDays.
    stability: card.fsrs?.stability ?? card.intervalDays ?? 0,
    reps: card.reps,
    ...(card.fsrs
      ? {
          lapses: card.fsrs.lapses,
          state: card.fsrs.state,
        }
      : {}),
    ...(last ? { last } : {}),
  };
}

/** The per-problem stats slice: mistake-log writes keep its identity, so readers skip them. */
type ProgressStats = Pick<ProgressData, 'stats'>;

export interface LearningStateSources {
  progress: ProgressStats;
  readings: ReadingData;
  assessments: AssessmentData;
  srs: SrsData;
  /** Optional until callers wire the type-along sync store. */
  typeAlong?: TypeAlongProgressData;
}

const EMPTY_TYPEALONG: TypeAlongProgressData = { byItem: {} };

/** Pure persistence-to-domain adapter used by hooks and non-React selectors. */
export function learningStateFor(item: Item, sources: LearningStateSources): LearningItemState {
  const card = cardFor(item.id, item.pluginId, sources.srs.cards);
  const stat = statFor(sources.progress, item.id);
  const assessment = assessmentFor(sources.assessments, item.id);
  const review = toReviewCard(card);
  const typeAlongBestPct = bestTypeAlongProgress(sources.typeAlong ?? EMPTY_TYPEALONG, item.id);
  const recallPassed =
    item.kind === 'problem' &&
    isRecallProblemCompleted(sources.assessments, item.pluginId ?? item.id);
  return resolveLearningState(item, {
    ...(stat ? { stat } : {}),
    read: readFor(sources.readings, item.id),
    ...(assessment ? { assessment } : {}),
    ...(review ? { review } : {}),
    ...(recallPassed ? { recallPassed } : {}),
    typeAlongBestPct,
  });
}

type CachedLearningState = {
  state: LearningItemState;
  /** The type-along generation `state` was last confirmed against. */
  typeAlong: TypeAlongProgressData;
  /** Whether type-along had started for this item — all `learningStateFor` reads from it. */
  typeAlongStarted: boolean;
};

type ResolverCarry = {
  stats: ProgressData['stats'];
  readings: ReadingData;
  assessments: AssessmentData;
  srs: SrsData;
  cache: WeakMap<Item, CachedLearningState>;
};

interface StudyMemoState {
  sharedCarry: ResolverCarry | null;
  startedSignatureFor: TypeAlongProgressData | null;
  startedSignature: string;
  lastReviewCardsInput: Record<string, SrsCard> | null;
  lastReviewCards: Record<string, ReviewCard> | null;
}

const STUDY_MEMO_TOKEN = createRuntimeToken<StudyMemoState>('store/study/memo');

function getStudyMemo(runtime: AppRuntime): StudyMemoState {
  return runtime.get(STUDY_MEMO_TOKEN, (rt) => {
    const state: StudyMemoState = {
      sharedCarry: null,
      startedSignatureFor: null,
      startedSignature: '',
      lastReviewCardsInput: null,
      lastReviewCards: null,
    };
    rt.onAccountReset(() => {
      state.sharedCarry = null;
      state.startedSignatureFor = null;
      state.startedSignature = '';
      state.lastReviewCardsInput = null;
      state.lastReviewCards = null;
    });
    return state;
  });
}

/**
 * Everything `learningStateFor` reads from type-along progress: which items
 * the learner has started typing. Type-along is cosmetic and gates nothing, so
 * progress commits (about once a second while the learner types) almost never
 * change this. One-entry memo: every subscriber asks about the same snapshot.
 */
function typeAlongStartedSignature(memo: StudyMemoState, data: TypeAlongProgressData): string {
  if (data === memo.startedSignatureFor) return memo.startedSignature;
  let signature = '';
  for (const [id, record] of Object.entries(data.byItem)) {
    if (record.bestProgress > 0) signature += `${id}\n`;
  }
  memo.startedSignatureFor = data;
  memo.startedSignature = signature;
  return signature;
}

/** Canonical reactive state resolver for map, dashboard, library, unlocks, and next-up. */
export function useLearningStateResolver(): (item: Item) => LearningItemState {
  const runtime = useAppRuntime();
  const memo = getStudyMemo(runtime);
  const stats = useProgressStats();
  const readings = useReadings();
  const assessments = useAssessments();
  const srs = useSrsData();
  const selectStartedSignature = useCallback(
    (data: TypeAlongProgressData) => typeAlongStartedSignature(memo, data),
    [memo],
  );
  // Subscribed for the re-render only: lookups read the live snapshot.
  useTypeAlongProgressSelector(selectStartedSignature);
  return useMemo(() => {
    const sources: LearningStateSources = {
      progress: { stats },
      readings,
      assessments,
      srs,
    };
    // Memoized across every resolver instance sharing this runtime.
    // `learningStateFor` is not cheap — an FSRS lookup, statFor, assessmentFor
    // and a `toReviewCard` allocation — and callers hit it in tight loops:
    // buildAtlasGraph resolves 3-5 times per item across every course, and
    // CourseTree/CategoryGrid recount mastered items on every accordion toggle.
    // A change to stats, readings, assessments (Recall Dojo completions
    // included) or srs starts a fresh cache — a mistake-log write leaves the
    // stats map as it was, and the cache with it. Type-along commits are the
    // exception: they land about once a second while the learner types and
    // touch one item. Keep this function identity stable across those commits
    // so library mark scans do not rebuild; lookups still read the latest
    // type-along snapshot.
    const prev = memo.sharedCarry;
    const cache =
      prev &&
      prev.stats === stats &&
      prev.readings === readings &&
      prev.assessments === assessments &&
      prev.srs === srs
        ? prev.cache
        : new WeakMap<Item, CachedLearningState>();
    memo.sharedCarry = { stats, readings, assessments, srs, cache };
    return (item: Item) => {
      const latestTypeAlong = typeAlongProgressSnapshot();
      const hit = cache.get(item);
      if (hit && hit.typeAlong === latestTypeAlong) return hit.state;
      const started = bestTypeAlongProgress(latestTypeAlong, item.id) > 0;
      if (hit && hit.typeAlongStarted === started) {
        hit.typeAlong = latestTypeAlong;
        return hit.state;
      }
      const state = learningStateFor(item, { ...sources, typeAlong: latestTypeAlong });
      cache.set(item, { state, typeAlong: latestTypeAlong, typeAlongStarted: started });
      return state;
    };
  }, [memo, stats, readings, assessments, srs]);
}

// One-entry memo, same shape as schedulableSrsCards: useSchedulerPort,
// useReviewQueue and useDueCount all call this with the identical (stable)
// schedulable map on every minute tick, and each call rebuilt every card.
function toReviewCards(
  memo: StudyMemoState,
  cards: Record<string, SrsCard>,
): Record<string, ReviewCard> {
  if (memo.lastReviewCards && cards === memo.lastReviewCardsInput) return memo.lastReviewCards;
  const out: Record<string, ReviewCard> = {};
  for (const [id, card] of Object.entries(cards)) {
    const mapped = toReviewCard(card);
    if (mapped) out[id] = mapped;
  }
  memo.lastReviewCardsInput = cards;
  memo.lastReviewCards = out;
  return out;
}

/** Absent / empty stats surface as `undefined` for domain ports (not an empty shell). */
function presentStat(progress: ProgressStats, id: string) {
  const s = statFor(progress, id);
  if (s.attempts === 0 && !s.mastered && !s.runPassed) return undefined;
  return s;
}

export function useProgressPort(): ProgressPort {
  const stats = useProgressStats();
  return useMemo(() => {
    const progress = { stats };
    return {
      statFor: (id: string) => presentStat(progress, id),
      recordAttempt,
      setMastered,
      logMistake,
    };
  }, [stats]);
}

export function useSchedulerPort(): SchedulerPort {
  const runtime = useAppRuntime();
  const memo = getStudyMemo(runtime);
  const srs = useSrsData();
  const { catalog } = useCatalog();
  return useMemo(() => {
    const cards = toReviewCards(memo, schedulableSrsCards(srs.cards, catalog));
    return {
      scheduleReview,
      dueCards: (now: number) => reviewQueue(cards, now),
    };
  }, [catalog, memo, srs]);
}

interface MinuteTickState {
  listeners: Set<() => void>;
  intervalId: number | null;
  currentMinute: number;
}

const MINUTE_TICK_TOKEN = createRuntimeToken<MinuteTickState>('store/study/minuteTick');

function minuteNow(): number {
  return Math.floor(Date.now() / 60_000);
}

function getMinuteTickState(runtime: AppRuntime): MinuteTickState {
  return runtime.get(MINUTE_TICK_TOKEN, () => ({
    listeners: new Set(),
    intervalId: null,
    currentMinute: minuteNow(),
  }));
}

export function useMinuteTick(): number {
  const runtime = useAppRuntime();
  const tickState = getMinuteTickState(runtime);
  const subscribe = useCallback(
    (listener: () => void): (() => void) => {
      const notifyMinute = (): void => {
        const next = minuteNow();
        if (next === tickState.currentMinute) return;
        tickState.currentMinute = next;
        for (const cb of tickState.listeners) cb();
      };
      if (tickState.listeners.size === 0) {
        tickState.currentMinute = minuteNow();
        // One shared interval per runtime (sidebar, dashboard, command center
        // each mounted their own before), skipped while the tab is hidden — a
        // backgrounded tab must not wake permanently-mounted chrome every 60s.
        // visibilitychange resyncs the bucket the moment the tab comes back.
        tickState.intervalId = window.setInterval(() => {
          if (!document.hidden) notifyMinute();
        }, 60_000);
        document.addEventListener('visibilitychange', notifyMinute);
      }
      tickState.listeners.add(listener);
      return () => {
        tickState.listeners.delete(listener);
        if (tickState.listeners.size === 0 && tickState.intervalId !== null) {
          window.clearInterval(tickState.intervalId);
          tickState.intervalId = null;
          document.removeEventListener('visibilitychange', notifyMinute);
        }
      };
    },
    [tickState],
  );
  // The cached bucket, not Date.now(): a snapshot that can move between render
  // and commit without a notify is a tear at every minute boundary.
  const getSnapshot = useCallback(() => tickState.currentMinute, [tickState]);
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function useMasteryPort(): MasteryPort {
  const stats = useProgressStats();
  const srs = useSrsData();
  const { catalog } = useCatalog();
  return useMemo(() => {
    const progress = { stats };
    const cards = canonicalSrsCards(srs.cards, catalog);
    return {
      proficiencyFor: (id: string) => {
        const item = catalog.getItem(id);
        const card = cardFor(id, item?.pluginId, cards) ?? cardFor(id, item?.pluginId, srs.cards);
        return proficiencyOf(toReviewCard(card), presentStat(progress, id), Date.now());
      },
      bandFor: (id: string) => {
        const item = catalog.getItem(id);
        const card = cardFor(id, item?.pluginId, cards) ?? cardFor(id, item?.pluginId, srs.cards);
        return bandOf(toReviewCard(card), presentStat(progress, id), Date.now());
      },
    };
  }, [catalog, stats, srs]);
}

/** Stable identity so a locked queue never churns downstream memos. */
const EMPTY_QUEUE: string[] = [];

/** Due problem ids, most overdue first — the batch a "Review N due" CTA should open. */
export function useReviewQueue(limit?: number): string[] {
  // The review queue is the memorization READ product — locked out it reads
  // empty. Grading writes still schedule cards, so the queue is fully populated
  // the moment the learner upgrades. (Mirror, not the shell hook: the layer
  // boundary keeps premium code out of the store.)
  const allowed = useMemorizationAllowed();
  const srs = useSrsData();
  const { catalog } = useCatalog();
  // Recompute when the minute bucket advances so cards that become due
  // while the tab sits open appear without an SRS store mutation.
  const minute = useMinuteTick();
  // The minute tick re-runs the memo even when no card crossed its due time;
  // handing back the previous array when the ids and order match keeps every
  // memo keyed on the queue (the dashboard's recommendation walk) from re-running.
  const previous = useRef<string[]>(EMPTY_QUEUE);
  return useMemo(() => {
    if (!allowed) return EMPTY_QUEUE;
    const now = Math.max(Date.now(), minute * 60_000);
    const next = reviewQueue(schedulableSrsCards(srs.cards, catalog), now, limit);
    const prev = previous.current;
    if (prev.length === next.length && prev.every((id, index) => id === next[index])) return prev;
    previous.current = next;
    return next;
  }, [allowed, catalog, limit, minute, srs]);
}

export function useDueCount(): number {
  const allowed = useMemorizationAllowed();
  const srs = useSrsData();
  const { catalog } = useCatalog();
  const minute = useMinuteTick();
  return useMemo(() => {
    if (!allowed) return 0;
    const now = Math.max(Date.now(), minute * 60_000);
    return dueCount(schedulableSrsCards(srs.cards, catalog), now);
  }, [allowed, catalog, minute, srs]);
}
