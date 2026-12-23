import { useEffect, useState } from 'react';
import { XIcon } from 'lucide-react';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { accountScopedMap } from '@/lib/session/accountScopedMap';
import { useMlGate } from '@/hooks/useMlInsight';
import {
  approachLabel,
  codeSnapshotKey,
  compareWithReference,
  complexityLabel,
  MIN_PASSIVE_CONFIDENCE,
  useCodeInsight,
} from '@/hooks/codeInsight';

interface SettledInsight {
  approach: string | null;
  time: string | null;
}

/**
 * Session memory per passing snapshot: what it read as, and whether the
 * learner waved it off. Re-running the suite on unchanged code must neither
 * ask the model again (once the request cache has aged out) nor bring back a
 * line the learner dismissed.
 */
const MAX_REMEMBERED = 32;
const remembered = accountScopedMap<string, SettledInsight>();
const dismissed = accountScopedMap<string, true>();

function remember(key: string, insight: SettledInsight): void {
  remembered.delete(key);
  remembered.set(key, insight);
  while (remembered.size > MAX_REMEMBERED) {
    const oldest = remembered.keys().next().value;
    if (oldest === undefined) break;
    remembered.delete(oldest);
  }
}

/** @internal test-only */
export function resetSolutionInsightMemoryForTests(): void {
  remembered.clear();
  dismissed.clear();
}

function confident(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_PASSIVE_CONFIDENCE;
}

/**
 * "Your solution reads as Two pointers in O(n²) time — the reference runs in
 * O(n)." under a suite the learner just passed: the model's reading of the code
 * that passed, compared with the published bound when the problem has one.
 *
 * Mounted only under an accepted suite and keyed to the exact source that suite
 * graded, so it asks once per passing snapshot and never while the learner
 * types. It shares its request bodies with the Analyze popover, which therefore
 * opens from the cache after a pass. Guests, a closed tools route and a
 * low-confidence guess all render nothing.
 */
export function RunSolutionInsight({
  code,
  lang,
  referenceTime,
}: {
  /** The exact source the accepted suite graded. */
  code: string | null | undefined;
  lang: string;
  /** Published time bound for the method being solved, when the catalog has one. */
  referenceTime?: string | undefined;
}) {
  const { gate, owner } = useMlGate('tools');
  const snapshot = code?.trim() ? code : null;
  const key =
    gate === 'open' && owner && snapshot ? `${owner}\0${codeSnapshotKey(snapshot, lang)}` : null;
  const [, setDismissals] = useState(0);
  const hidden = key === null || dismissed.has(key);
  const known = key ? remembered.get(key) : undefined;
  const { approach, complexity } = useCodeInsight(!hidden && !known ? snapshot : null, lang);

  const settled =
    (approach.status === 'ready' || approach.status === 'unavailable') &&
    (complexity.status === 'ready' || complexity.status === 'unavailable');
  const liveApproach =
    approach.status === 'ready' &&
    typeof approach.data?.approach === 'string' &&
    confident(approach.data.confidence)
      ? approach.data.approach
      : null;
  const liveTime =
    complexity.status === 'ready' &&
    typeof complexity.data?.time === 'string' &&
    confident(complexity.data.confidence)
      ? complexity.data.time
      : null;

  useEffect(() => {
    if (key && settled && !known) remember(key, { approach: liveApproach, time: liveTime });
  }, [key, known, liveApproach, liveTime, settled]);

  if (key === null) return null;
  const view = hidden
    ? null
    : (known ?? (settled ? { approach: liveApproach, time: liveTime } : null));
  const shown = view && (view.approach !== null || view.time !== null) ? view : null;
  const comparison = shown?.time ? compareWithReference(shown.time, referenceTime) : null;

  if (!shown) return null;
  return (
    <div
      className="tal-run__suite-perf flex items-start gap-1.5"
      data-testid="run-solution-insight"
    >
      {/* The suite has been read by the time the model answers, so the late
          line is announced rather than appearing silently below it. */}
      <MlBadge className="mt-px" />
      <p className="m-0 min-w-0 flex-1" aria-live="polite">
        <strong className="font-semibold text-ink2">Your solution</strong> reads as{' '}
        {shown.approach ? (
          <strong className="font-semibold text-ink2">{approachLabel(shown.approach)}</strong>
        ) : null}
        {shown.approach && shown.time ? ' in ' : null}
        {shown.time ? (
          <>
            <span className="font-mono text-ink2">{complexityLabel(shown.time)}</span> time
          </>
        ) : null}
        {comparison === null ? (
          '.'
        ) : comparison.verdict === 'matches' ? (
          ' — the same bound as the reference.'
        ) : (
          <>
            {' '}
            — the reference runs in <span className="font-mono">{comparison.reference}</span>.
          </>
        )}{' '}
        <span className="text-ink3">Estimated from the code, not measured.</span>
      </p>
      <button
        tabIndex={0}
        type="button"
        className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink3 transition hover:bg-panel2 hover:text-ink"
        aria-label="Dismiss the solution estimate"
        onClick={() => {
          dismissed.set(key, true);
          setDismissals((count) => count + 1);
        }}
      >
        <XIcon className="h-3 w-3" aria-hidden />
      </button>
    </div>
  );
}
