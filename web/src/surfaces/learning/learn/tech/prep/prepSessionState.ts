import type { TechPrepRating } from '@/platform/api/techPrepApi';
import type { PrepQuestion } from './prepQuestions';

/** How many other questions come between a miss and its second try. */
const RETRY_GAP = 3;

export interface PrepSessionState {
  /** What is still to be asked; the first is on screen. */
  readonly queue: readonly PrepQuestion[];
  /** The first grade each question got, which is the honest one. */
  readonly firstGrades: ReadonlyMap<string, TechPrepRating>;
  readonly total: number;
}

export function startPrepSession(queue: readonly PrepQuestion[]): PrepSessionState {
  return { queue, firstGrades: new Map(), total: queue.length };
}

/** Moves on. A question missed the first time comes back once before the end. */
export function answerPrepQuestion(
  state: PrepSessionState,
  rating: TechPrepRating,
): PrepSessionState {
  const [question, ...rest] = state.queue;
  if (!question) return state;
  const seen = state.firstGrades.has(question.id);
  const queue =
    rating === 1 && !seen
      ? [...rest.slice(0, RETRY_GAP), question, ...rest.slice(RETRY_GAP)]
      : rest;
  return {
    ...state,
    queue,
    firstGrades: seen ? state.firstGrades : new Map(state.firstGrades).set(question.id, rating),
  };
}
