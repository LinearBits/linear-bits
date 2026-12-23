import { useEffect, useRef, useState } from 'react';
import { GitMergeIcon, XIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { isFeedbackOpen, type AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { Chip } from '@admin/modules/feedback/feedbackChip';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import {
  fetchFeedbackDuplicates,
  fetchFeedbackTriage,
  type FeedbackMlSubject,
  type FeedbackSignals,
} from './mlLabApi';
import { pctLabel } from './mlLabUi';

/** Same hues the feedback module gives kinds and priorities, so a suggestion reads in place. */
const CATEGORY_TONE: Record<string, string> = {
  bug: '#f87171',
  feature_request: '#fbbf24',
  billing: '#34d399',
  refund: '#34d399',
  content_error: '#fb923c',
  account: '#a78bfa',
  performance: '#38bdf8',
  praise: '#f472b6',
  question: '#a78bfa',
  other: '#94a3b8',
};

const PRIORITY_TONE: Record<string, string> = { p1: '#f87171', p2: '#fbbf24', p3: '#94a3b8' };

const SENTIMENT_TONE: Record<string, string> = {
  negative: '#f87171',
  neutral: '#94a3b8',
  positive: '#34d399',
};

/** Suggested priorities, most urgent first. */
export const SUGGESTED_PRIORITIES = ['p1', 'p2', 'p3'] as const;
export type SuggestedPriority = (typeof SUGGESTED_PRIORITIES)[number];

/** Coalesces the reloads a triage pass fires back to back into one request. */
const TRIAGE_DEBOUNCE_MS = 120;
const EMPTY: ReadonlyMap<string, FeedbackSignals> = new Map<string, FeedbackSignals>([]);

function label(value: string): string {
  return value.replace(/_/g, ' ');
}

/**
 * The models' read of each listed report, by id: one request per page (and
 * none for reports already read at this version). Empty while loading and
 * whenever the models are unavailable, so a caller never has to tell those
 * apart from "no suggestion".
 */
export function useFeedbackTriage(
  reports: readonly FeedbackMlSubject[],
): ReadonlyMap<string, FeedbackSignals> {
  const runtime = useAppRuntime();
  const key = reports.map((report) => `${report.id}@${report.updatedAt ?? ''}`).join('|');
  const latest = useRef(reports);
  latest.current = reports;
  const [debouncedKey, setDebouncedKey] = useState('');
  useEffect(() => {
    if (!key) {
      setDebouncedKey('');
      return;
    }
    const timer = setTimeout(() => setDebouncedKey(key), TRIAGE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key]);
  const triageQuery = useAccountQuery(
    debouncedKey
      ? accountQuery(
          ['admin', 'ml', 'feedback-triage', debouncedKey],
          () => fetchFeedbackTriage(latest.current, runtime),
          { staleTime: 0 },
        )
      : null,
  );
  return key && debouncedKey ? (triageQuery.data ?? EMPTY) : EMPTY;
}

function describe(signals: FeedbackSignals): string {
  const parts = [
    signals.category ? label(signals.category) : '',
    signals.priority ? `priority ${signals.priority.toUpperCase()}` : '',
    signals.sentiment ? `${signals.sentiment.label} tone` : '',
  ].filter(Boolean);
  return parts.join(', ');
}

/**
 * The inbox row's compact read: suggested priority and category in one chip.
 * Text, not color, carries the meaning; the title spells out that it is a
 * suggestion beside the operator's own priority.
 */
export function FeedbackTriageChip({ signals }: { signals: FeedbackSignals | undefined }) {
  if (!signals || (!signals.category && !signals.priority)) return null;
  const text = [signals.priority.toUpperCase(), label(signals.category)]
    .filter(Boolean)
    .join(' · ');
  return (
    <Chip
      tone={PRIORITY_TONE[signals.priority] ?? CATEGORY_TONE[signals.category] ?? '#94a3b8'}
      title={`Suggested by feedback rules. ${describe(signals)}. Your own priority and kind stay authoritative.`}
    >
      <span className="sr-only">Suggested: </span>
      {text}
    </Chip>
  );
}

/**
 * The feedback_triage and sentiment models' read of one report, as chips under
 * its message. Advisory only — nothing is written back — and silent: while it
 * loads, and whenever the models are unavailable, it renders nothing at all.
 * Shares the inbox's request and cache, so opening a listed report costs none.
 */
export function FeedbackMlSignals({ record }: { record: FeedbackMlSubject }) {
  // A fresh one-item list each render is fine: the hook keys on id@updatedAt.
  const signals = useFeedbackTriage([record]).get(record.id);

  if (!signals) return null;
  const alternatives = signals.top
    .filter((row) => row.category && row.category !== signals.category)
    .slice(0, 2)
    .map((row) => `${label(row.category)} ${pctLabel(row.p)}`)
    .join(', ');
  const categoryTitle = [
    alternatives ? `Also: ${alternatives}` : '',
    signals.keywords.length > 0 ? `Keywords: ${signals.keywords.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-label="Feedback triage suggestion"
    >
      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-ink3">
        Suggested by rules
      </span>
      {signals.category ? (
        <Chip
          tone={CATEGORY_TONE[signals.category] ?? CATEGORY_TONE.other!}
          {...(categoryTitle ? { title: categoryTitle } : {})}
        >
          {label(signals.category)}
        </Chip>
      ) : null}
      {signals.priority ? (
        <Chip
          tone={PRIORITY_TONE[signals.priority] ?? PRIORITY_TONE.p3!}
          title="Suggested priority"
        >
          {signals.priority}
        </Chip>
      ) : null}
      {signals.sentiment ? (
        <Chip
          tone={SENTIMENT_TONE[signals.sentiment.label] ?? SENTIMENT_TONE.neutral!}
          title={`Sentiment score ${signals.sentiment.score.toFixed(2)} (−1 to 1)`}
        >
          {signals.sentiment.label}
        </Chip>
      ) : null}
    </div>
  );
}

/**
 * "Possible duplicate of FB-… (82%)" on an open, unmerged report, from the
 * neardup model. Merge runs the inbox's own merge (the report closes as a
 * duplicate of that one, without emailing the reporter); Dismiss hides the
 * suggestion for this report. Renders nothing while loading, when the model is
 * unavailable, or when it finds nothing.
 */
export function FeedbackPossibleDuplicate({
  record,
  canMerge,
  onMerge,
  onOpen,
}: {
  record: AdminFeedbackRecord;
  /** False for a view grant or while a save is in flight. */
  canMerge: boolean;
  /** The inbox's merge; resolves to an inline error, or '' once merged. */
  onMerge?: ((into: string, notifyReporter: boolean) => Promise<string>) | undefined;
  onOpen?: ((id: string) => void) | undefined;
}) {
  const runtime = useAppRuntime();
  const eligible =
    !record.duplicateOf &&
    isFeedbackOpen(record.status) &&
    Boolean(`${record.subject ?? ''}${record.message ?? ''}`.trim());
  const recordKey = `${record.id}@${record.updatedAt ?? ''}`;
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null);
  const error = errorState?.key === recordKey ? errorState.message : '';

  const duplicateQuery = useAccountQuery(
    eligible
      ? accountQuery(
          ['admin', 'ml', 'feedback-duplicates', record.id, record.updatedAt],
          async () => {
            const rows = await fetchFeedbackDuplicates(
              {
                id: record.id,
                updatedAt: record.updatedAt,
              },
              runtime,
            );
            return rows?.[0] ?? null;
          },
          { staleTime: 0 },
        )
      : null,
  );
  const match = eligible ? (duplicateQuery.data ?? null) : null;

  if (!eligible || !match || dismissed.has(`${record.id}:${match.id}`)) return null;
  const similarity = pctLabel(match.similarity);
  const merge = async () => {
    if (!onMerge || busy) return;
    setBusy(true);
    setErrorState(null);
    const message = await onMerge(match.reference, false);
    setBusy(false);
    if (message) setErrorState({ key: recordKey, message });
  };

  return (
    <div
      role="group"
      aria-label="Possible duplicate"
      className="space-y-1 rounded-lg border border-dashed border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_30%,transparent)] px-2.5 py-1.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <GitMergeIcon className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
        <span className="text-ink2">
          Possible duplicate of{' '}
          {onOpen ? (
            <button
              tabIndex={0}
              type="button"
              className="rounded font-mono font-semibold text-ink underline-offset-2 hover:text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
              aria-label={`Open ${match.reference}`}
              onClick={() => onOpen(match.id)}
            >
              {match.reference}
            </button>
          ) : (
            <span className="font-mono font-semibold text-ink">{match.reference}</span>
          )}{' '}
          <span className="text-ink3" title="How much of the wording the two reports share">
            ({similarity})
          </span>
        </span>
        <span className="ms-auto flex items-center gap-1">
          {/* Kept on screen while its own merge runs: the host's save flag
              turns canMerge off for the duration. */}
          {onMerge && (canMerge || busy) ? (
            <button
              tabIndex={busy || !canMerge ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={busy || !canMerge}
              title={`Close this report as a duplicate of ${match.reference}. The reporter is not emailed; merge from the Workflow tab to email them.`}
              onClick={() => void merge()}
            >
              {busy ? 'Merging…' : `Merge into ${match.reference}`}
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="rounded-full p-1 text-ink3 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
            aria-label="Dismiss the duplicate suggestion"
            title="Not a duplicate"
            onClick={() => setDismissed((prev) => new Set(prev).add(`${record.id}:${match.id}`))}
          >
            <XIcon className="h-3 w-3" aria-hidden="true" />
          </button>
        </span>
      </div>
      {match.subject ? <p className="truncate text-[11px] text-ink3">{match.subject}</p> : null}
      {error ? (
        <p role="alert" className="text-[11px] text-bad">
          {error}
        </p>
      ) : null}
    </div>
  );
}
