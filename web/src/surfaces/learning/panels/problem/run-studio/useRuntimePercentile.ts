/**
 * Reads the server's runtime ranking for an accepted suite.
 *
 * Three outcomes are deliberately different states, because collapsing them is
 * how a percentile becomes a lie: `ranked` (the server compared it), `small-sample`
 * (the server refused to compare it, and says so), and `unavailable` (no server
 * tier for this learner — anonymous, offline, or the endpoint is not deployed).
 * `unavailable` renders nothing at all: an absent backend is a supported mode of
 * this app, not an error to report on every solved problem.
 *
 * A ranking the server computed from a handful of submissions is downgraded here
 * rather than shown — see MIN_RANKED_SAMPLE.
 */
import { runtimePercentileQuery } from '@/platform/api/queries/runtimePercentileQueries';
import { useAccountQuery } from '@/platform/api/query/accountQuery';

export type RuntimePercentileState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ranked'; percentile: number; sampleSize: number }
  | { kind: 'small-sample'; sampleSize: number; required: number }
  | { kind: 'unavailable' };

const IDLE: RuntimePercentileState = { kind: 'idle' };
const LOADING: RuntimePercentileState = { kind: 'loading' };
const UNAVAILABLE: RuntimePercentileState = { kind: 'unavailable' };

/**
 * Below this many compared submissions a "percentile" is a coin toss dressed as a
 * statistic — one other learner makes every result 0% or 100%. The server owns the
 * real threshold; this is a client-side floor so that a server which ships without
 * one (or before it has traffic) cannot put a meaningless ranking on screen. The
 * learner is told the truth instead: how many submissions exist so far.
 */
const MIN_RANKED_SAMPLE = 5;

function rankedState(percentile: number, sampleSize: number): RuntimePercentileState {
  if (sampleSize >= MIN_RANKED_SAMPLE) return { kind: 'ranked', percentile, sampleSize };
  // A ranking whose sample the server never reported cannot be described honestly
  // — "faster than 71% of 0 submissions" is nonsense — so nothing is rendered.
  if (sampleSize <= 0) return { kind: 'unavailable' };
  return { kind: 'small-sample', sampleSize, required: 0 };
}

export function useRuntimePercentile(query: {
  accepted: boolean;
  itemId: string;
  language: string;
  /** Client-measured wall time for the suite; 0 when nothing was measured. */
  runtimeMs: number;
}): RuntimePercentileState {
  const { accepted, itemId, language, runtimeMs } = query;
  const measured = accepted && !!itemId && runtimeMs > 0;
  const {
    data: result,
    isPending,
    isError,
  } = useAccountQuery(measured ? runtimePercentileQuery(itemId, language, runtimeMs) : null);
  if (!measured) return IDLE;
  if (isPending) return LOADING;
  // A transport that throws is as unreadable as one that answers nothing.
  if (isError || !result) return UNAVAILABLE;
  return result.status === 'ranked'
    ? rankedState(result.percentile, result.sampleSize)
    : { kind: 'small-sample', sampleSize: result.sampleSize, required: result.required };
}
