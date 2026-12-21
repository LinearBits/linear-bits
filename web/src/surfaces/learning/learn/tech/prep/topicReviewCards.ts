import { createEmptyCard, fsrs, State, type Card, type Grade } from 'ts-fsrs';
import type { TechPrepRating, TechPrepReview } from '@/platform/api/techPrepApi';
import { hydrateFsrsCard } from '@/store/persistence/srs';

/** One question's place in the review schedule. */
export interface TopicReviewCard {
  readonly questionId: string;
  readonly skillId: string;
  /** Due time in ms. */
  readonly due: number;
  readonly intervalDays: number;
  readonly reps: number;
  readonly lastRating: number;
  readonly fsrs: Card;
  /** When it was last graded, in ms. */
  readonly updatedAt: number;
}

export type TopicReviewCards = Readonly<Record<string, TopicReviewCard>>;

/**
 * What the schedule says about a question. `solid` means the scheduler trusts
 * it for a week or more; `learning` is everything answered before that.
 */
export type RecallStrength = 'new' | 'learning' | 'solid';

export const TOPIC_RATINGS: readonly { rating: TechPrepRating; label: string }[] = [
  { rating: 1, label: 'Again' },
  { rating: 2, label: 'Hard' },
  { rating: 3, label: 'Good' },
  { rating: 4, label: 'Easy' },
];

const SOLID_INTERVAL_DAYS = 7;

const scheduler = fsrs();

function toCard(
  questionId: string,
  skillId: string,
  rating: number,
  card: Card,
  now: number,
): TopicReviewCard {
  return {
    questionId,
    skillId,
    due: card.due.getTime(),
    intervalDays: Math.max(0, Math.round(card.scheduled_days)),
    reps: card.reps,
    lastRating: rating,
    fsrs: card,
    updatedAt: now,
  };
}

export function gradeTopicCard(
  question: { readonly id: string; readonly skillId: string },
  previous: TopicReviewCard | undefined,
  rating: TechPrepRating,
  now: number = Date.now(),
): TopicReviewCard {
  const at = new Date(now);
  const { card } = scheduler.next(previous?.fsrs ?? createEmptyCard(at), at, rating as Grade);
  return toCard(question.id, question.skillId, rating, card, now);
}

/** When each grade would bring the question back, in ms from now. */
export function previewTopicGrades(
  previous: TopicReviewCard | undefined,
  now: number = Date.now(),
): Readonly<Record<TechPrepRating, number>> {
  const at = new Date(now);
  const preview = scheduler.repeat(previous?.fsrs ?? createEmptyCard(at), at);
  const wait = (rating: TechPrepRating) => preview[rating as Grade].card.due.getTime() - now;
  return { 1: wait(1), 2: wait(2), 3: wait(3), 4: wait(4) };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** A wait in the largest unit that reads naturally: "10 min", "3 days", "2 months". */
export function waitLabel(ms: number): string {
  const unit = (count: number, singular: string) =>
    `${count} ${singular}${count === 1 || singular === 'min' ? '' : 's'}`;
  if (ms < HOUR) return unit(Math.max(1, Math.round(ms / MINUTE)), 'min');
  if (ms < DAY) return unit(Math.round(ms / HOUR), 'hour');
  const days = Math.round(ms / DAY);
  if (days < 45) return unit(days, 'day');
  if (days < 365) return unit(Math.round(days / 30), 'month');
  return unit(Math.round(days / 365), 'year');
}

export function isTopicCardDue(
  card: TopicReviewCard | undefined,
  now: number = Date.now(),
): boolean {
  return card !== undefined && card.due <= now;
}

export function recallStrength(card: TopicReviewCard | undefined): RecallStrength {
  if (!card) return 'new';
  return card.fsrs.state === State.Review && card.intervalDays >= SOLID_INTERVAL_DAYS
    ? 'solid'
    : 'learning';
}

export interface RecallCounts {
  readonly total: number;
  readonly fresh: number;
  readonly learning: number;
  readonly solid: number;
  readonly due: number;
}

export function countRecall(
  questionIds: Iterable<string>,
  cards: TopicReviewCards,
  now: number = Date.now(),
): RecallCounts {
  const counts = { total: 0, fresh: 0, learning: 0, solid: 0, due: 0 };
  for (const id of questionIds) {
    const card = Object.hasOwn(cards, id) ? cards[id] : undefined;
    counts.total += 1;
    const strength = recallStrength(card);
    if (strength === 'new') counts.fresh += 1;
    else counts[strength] += 1;
    if (isTopicCardDue(card, now)) counts.due += 1;
  }
  return counts;
}

/** Whether `candidate` holds more of the learner's work than `than`. */
function isFurtherAlong(candidate: TopicReviewCard, than: TopicReviewCard | undefined): boolean {
  if (!than || candidate.reps > than.reps) return true;
  return candidate.reps === than.reps && candidate.updatedAt > than.updatedAt;
}

export function mergeTopicCards(base: TopicReviewCards, added: TopicReviewCards): TopicReviewCards {
  const next: Record<string, TopicReviewCard> = { ...base };
  let changed = false;
  for (const [id, card] of Object.entries(added)) {
    if (!isFurtherAlong(card, next[id])) continue;
    next[id] = card;
    changed = true;
  }
  return changed ? next : base;
}

/** Rejects a row the scheduler could not continue from. */
export function parseTopicCard(value: unknown): TopicReviewCard | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Partial<Record<keyof TopicReviewCard, unknown>>;
  const card = hydrateFsrsCard(row.fsrs);
  if (!card || typeof row.questionId !== 'string' || typeof row.skillId !== 'string') return null;
  if (!row.questionId || !row.skillId || card.reps < 1) return null;
  const updatedAt =
    typeof row.updatedAt === 'string' ? Date.parse(row.updatedAt) : Number(row.updatedAt);
  return toCard(
    row.questionId,
    row.skillId,
    typeof row.lastRating === 'number' ? row.lastRating : 3,
    card,
    Number.isFinite(updatedAt) ? updatedAt : 0,
  );
}

export function topicCardsFromRows(rows: readonly TechPrepReview[] | undefined): TopicReviewCards {
  const cards: Record<string, TopicReviewCard> = {};
  for (const row of rows ?? []) {
    const card = parseTopicCard(row);
    if (card) cards[card.questionId] = card;
  }
  return cards;
}

interface DueSummary {
  /** Questions on a schedule at all. */
  readonly scheduled: number;
  readonly due: number;
  /** Topics the due questions belong to. */
  readonly dueTopics: number;
  /** When the next one that is not due yet comes back, in ms. */
  readonly nextDue: number | null;
}

export function summarizeDue(cards: TopicReviewCards, now: number = Date.now()): DueSummary {
  const topics = new Set<string>();
  let due = 0;
  let nextDue: number | null = null;
  const all = Object.values(cards);
  for (const card of all) {
    if (isTopicCardDue(card, now)) {
      due += 1;
      topics.add(card.skillId);
    } else if (nextDue === null || card.due < nextDue) nextDue = card.due;
  }
  return { scheduled: all.length, due, dueTopics: topics.size, nextDue };
}
