import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import {
  CheckIcon,
  ClipboardListIcon,
  CopyIcon,
  GitCompareIcon,
  Loader2Icon,
  MinusIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { EmptyStatePresentational } from '@linearbits/design';
import { cn } from '@/lib/utils/cn';
import {
  normalizeProgrammingLanguage,
  PROGRAMMING_LANGUAGE_LABELS,
} from '@/lib/programmingLanguage';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { ToolbarPopover } from '@/components/shared/ToolbarPopover';
import { shortAge } from '@/lib/utils/shortAge';
import { RUN_VERDICT_LABELS, type RunVerdict } from '@/lib/run/runVerdict';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import { SubmissionApproachChip } from './SubmissionApproachChip';
import { SubmissionDiffView } from './SubmissionDiffView';
import { submissionsApi } from './submissionsClient';
import {
  localSubmissionRows,
  useSubmissionHistory,
  type SubmissionRow,
} from './useSubmissionHistory';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { countLabel } from '@/lib/utils/plural';

function verdictLabel(verdict: string): string {
  if (verdict === 'unverified') return 'Ungraded run';
  return RUN_VERDICT_LABELS[verdict as RunVerdict] ?? (verdict || 'Submitted');
}

function displayedVerdict(verdict: string, shapeOnlyCases: boolean): string {
  return shapeOnlyCases && verdict === 'accepted' ? 'unverified' : verdict;
}

// A verdict this build does not know (or a server row with none) gets a neutral
// mark — a red X would claim a failure the row never reported.
function verdictIcon(verdict: string) {
  if (verdict === 'accepted') return <CheckIcon aria-hidden />;
  if (verdict === 'internal-error') return <TriangleAlertIcon aria-hidden />;
  if (!hasOwn(RUN_VERDICT_LABELS, verdict)) return <MinusIcon aria-hidden />;
  return <XIcon aria-hidden />;
}

function verdictTone(verdict: string): 'passed' | 'failed' | null {
  if (verdict === 'accepted') return 'passed';
  return hasOwn(RUN_VERDICT_LABELS, verdict) ? 'failed' : null;
}

function languageKey(value: string): string {
  return normalizeProgrammingLanguage(value) ?? value.trim().toLowerCase();
}

/** True when the submission was written in a different language than the active buffer. */
function languageMismatch(rowLanguage: string, activeLanguage: string | undefined): boolean {
  if (!rowLanguage || !activeLanguage) return false;
  return languageKey(rowLanguage) !== languageKey(activeLanguage);
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'passed', label: 'Passed' },
  { id: 'failed', label: 'Failed' },
  { id: 'unverified', label: 'Ungraded' },
] as const;

/**
 * Keys of the observed rows currently on screen in `list`. Only rows marked
 * `data-visible-key` are watched; without IntersectionObserver nothing counts as
 * visible, so lazy work falls back to waiting for the row to be expanded.
 */
function useVisibleRowKeys(list: HTMLElement | null, signature: string): ReadonlySet<string> {
  const [visible, setVisible] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (!list || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      setVisible((current) => {
        let next: Set<string> | null = null;
        for (const entry of entries) {
          const key = entry.target instanceof HTMLElement ? entry.target.dataset.visibleKey : null;
          if (!key || entry.isIntersecting === current.has(key)) continue;
          next ??= new Set(current);
          if (entry.isIntersecting) next.add(key);
          else next.delete(key);
        }
        return next ?? current;
      });
    });
    for (const row of list.querySelectorAll<HTMLElement>('[data-visible-key]')) {
      observer.observe(row);
    }
    return () => observer.disconnect();
  }, [list, signature]);
  return visible;
}

/**
 * The panel body, mounted only while the popover is open — the history read is a
 * network call and the toolbar renders on every problem, so it must not fire until
 * someone actually asks for it.
 */
function SubmissionHistoryPanel({
  itemId,
  entries,
  shapeOnlyCases,
  activeLanguage,
  onRestore,
}: {
  itemId: string;
  entries: RunHistoryEntry[];
  shapeOnlyCases: boolean;
  activeLanguage?: string | undefined;
  onRestore: (code: string) => void;
}) {
  const auth = useAuthOptional();
  const signedIn = Boolean(auth?.userId) && auth?.isAnonymous === false;
  const { canMark, planUnresolved, requireAccount } = usePersonalizationAccess({
    source: 'submissions',
    title: 'Save Run submissions with Pro',
    lede: 'Pro keeps your graded runs and source available across sessions and devices.',
  });
  const { rows, tier, loading, serverReachable } = useSubmissionHistory(itemId, entries, {
    serverEnabled: !auth || (signedIn && !auth.loading && !auth.authUnavailable),
    canSave: canMark,
  });
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [diffKey, setDiffKey] = useState<string | null>(null);
  const [code, setCode] = useState<Record<string, string>>({});
  const [failedKeys, setFailedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [armedKey, setArmedKey] = useState<string | null>(null);
  // One detail read per submission at a time: collapsing and reopening a row
  // joins the read already in flight, and closing the panel aborts them all.
  const detailReads = useRef(
    new Map<
      string,
      { controller: AbortController; done: ReturnType<typeof submissionsApi.detail> }
    >(),
  );
  useEffect(() => {
    const reads = detailReads.current;
    return () => {
      for (const read of reads.values()) read.controller.abort();
      reads.clear();
    };
  }, []);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [language, setLanguage] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'fastest'>('newest');
  const { copiedKey, copy: copySubmission } = useKeyedCopyFeedback(2000);

  const languages = useMemo(() => {
    const options = new Map<string, string>();
    for (const row of rows) {
      const key = languageKey(row.language);
      if (!key) continue;
      const known = normalizeProgrammingLanguage(key);
      options.set(key, known ? PROGRAMMING_LANGUAGE_LABELS[known] : row.language);
    }
    return options;
  }, [rows]);

  const selectedLanguage = languages.has(language) ? language : '';
  const filteredRows = useMemo(() => {
    const matches = rows.filter((row) => {
      if (selectedLanguage && languageKey(row.language) !== selectedLanguage) return false;
      if (filter === 'all') return true;
      const verdict = displayedVerdict(row.verdict, shapeOnlyCases);
      return filter === 'unverified' ? verdict === 'unverified' : verdictTone(verdict) === filter;
    });
    if (sort === 'oldest') return matches.sort((a, b) => (a.at || Infinity) - (b.at || Infinity));
    if (sort === 'fastest')
      return matches.sort((a, b) => (a.runtimeMs || Infinity) - (b.runtimeMs || Infinity));
    return matches.sort((a, b) => b.at - a.at);
  }, [rows, filter, selectedLanguage, sort, shapeOnlyCases]);

  const resetSelection = () => {
    setArmedKey(null);
    setOpenKey(null);
  };

  // Accepted rows get a lazy approach chip, asked for only while the row is on
  // screen or open — never one request per row when the list mounts.
  const [listEl, setListEl] = useState<HTMLOListElement | null>(null);
  const observedSignature = useMemo(
    () =>
      filteredRows
        .filter((row) => displayedVerdict(row.verdict, shapeOnlyCases) === 'accepted')
        .map((row) => row.key)
        .join('\n'),
    [filteredRows, shapeOnlyCases],
  );
  const visibleRows = useVisibleRowKeys(listEl, observedSignature);

  const handleCopy = useCallback(
    (key: string, text: string) => {
      void copySubmission(key, text);
    },
    [copySubmission],
  );

  const toggle = useCallback(
    async (row: SubmissionRow) => {
      setArmedKey(null);
      if (openKey === row.key) {
        setOpenKey(null);
        return;
      }
      setOpenKey(row.key);
      const markFailed = (failed: boolean) =>
        setFailedKeys((current) => {
          if (current.has(row.key) === failed) return current;
          const next = new Set(current);
          if (failed) next.add(row.key);
          else next.delete(row.key);
          return next;
        });
      markFailed(false);
      if (row.code !== undefined) {
        setCode((current) => ({ ...current, [row.key]: row.code ?? '' }));
        return;
      }
      if (code[row.key] !== undefined) return;
      // A local row past the device's code budget has nothing to fetch: saying so
      // beats a "Loading code…" that never resolves.
      if (!row.id) {
        markFailed(true);
        return;
      }
      const id = row.id;
      let read = detailReads.current.get(id);
      if (!read) {
        const controller = new AbortController();
        const done = submissionsApi
          .detail(id, controller.signal)
          .catch(() => null)
          .finally(() => detailReads.current.delete(id));
        read = { controller, done };
        detailReads.current.set(id, read);
      }
      const detail = await read.done;
      if (read.controller.signal.aborted) return;
      if (detail?.code) setCode((current) => ({ ...current, [row.key]: detail.code }));
      else markFailed(true);
    },
    [code, openKey],
  );

  return (
    <div className="tal-run__hist">
      <div className="tal-run__hist-head">
        <span role="status">
          {loading ? 'Loading submissions…' : countLabel(rows.length, 'submission')}
          {!loading && filteredRows.length < rows.length ? ` · ${filteredRows.length} shown` : ''}
        </span>
        {loading ? <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden /> : null}
      </div>
      {rows.length > 0 && !loading ? (
        <div
          className="tal-run__hist-filters flex-wrap"
          role="group"
          aria-label="Filter submissions by status"
        >
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              tabIndex={0}
              type="button"
              className={cn('tal-run__hist-filter-btn', filter === id && 'is-active')}
              onClick={() => {
                resetSelection();
                setFilter(id);
              }}
              aria-pressed={filter === id}
            >
              {label}
            </button>
          ))}
          {languages.size > 1 ? (
            <select
              aria-label="Submission language"
              value={selectedLanguage}
              onChange={(event) => {
                resetSelection();
                setLanguage(event.target.value);
              }}
              className="max-w-full rounded border border-edge bg-panel px-2 py-1 text-xs text-ink"
            >
              <option value="">All languages</option>
              {[...languages].map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          ) : null}
          {rows.length > 1 ? (
            <select
              aria-label="Sort submissions"
              value={sort}
              onChange={(event) => setSort(event.target.value as typeof sort)}
              className="max-w-full rounded border border-edge bg-panel px-2 py-1 text-xs text-ink"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="fastest">Fastest first</option>
            </select>
          ) : null}
        </div>
      ) : null}
      {rows.length === 0 ? (
        <EmptyStatePresentational
          compact
          icon={ClipboardListIcon}
          title="No submissions yet"
          description="Run the full suite and the attempt is recorded here with its code."
          className="tal-run__hist-empty my-2"
        />
      ) : filteredRows.length === 0 ? (
        <p className="tal-run__hist-empty">
          {selectedLanguage
            ? 'No matching submissions found.'
            : `No ${filter === 'unverified' ? 'ungraded' : filter} submissions found.`}
        </p>
      ) : (
        <ol className="tal-run__hist-list" ref={setListEl}>
          {filteredRows.map((row, rowIndex) => {
            const verdict = displayedVerdict(row.verdict, shapeOnlyCases);
            const expanded = openKey === row.key;
            const source = code[row.key];
            const prevRow = filteredRows[rowIndex + 1];
            const prevCode = prevRow ? (code[prevRow.key] ?? prevRow.code) : undefined;
            const canDiffPrev = Boolean(
              source !== undefined && prevCode !== undefined && prevCode !== source,
            );
            const showDiff = diffKey === row.key && canDiffPrev && prevCode !== undefined;
            const tone = verdictTone(verdict);
            const mismatch = languageMismatch(row.language, activeLanguage);
            const armed = armedKey === row.key;
            const accepted = verdict === 'accepted';
            return (
              <li
                key={row.key}
                data-status={tone ?? 'neutral'}
                {...(accepted ? { 'data-visible-key': row.key } : {})}
              >
                <button
                  tabIndex={0}
                  type="button"
                  className="tal-run__sub-row"
                  aria-expanded={expanded}
                  onClick={() => void toggle(row)}
                >
                  <span className={cn('tal-run__hist-icon', tone && `tal-run__hist-icon--${tone}`)}>
                    {verdictIcon(verdict)}
                  </span>
                  <span className="tal-run__hist-case">
                    {verdictLabel(verdict)}
                    {accepted ? (
                      <SubmissionApproachChip
                        code={source ?? row.code}
                        language={row.language}
                        active={expanded || visibleRows.has(row.key)}
                      />
                    ) : null}
                  </span>
                  <span className="tal-run__hist-meta font-mono tabular-nums">
                    {tier === 'mixed' && row.tier === 'local' ? 'This page · ' : ''}
                    {row.total > 0
                      ? `${row.passed}/${row.total}${verdict === 'unverified' ? ' returned' : ''} · `
                      : ''}
                    {row.runtimeMs > 0 ? `${row.runtimeMs}ms · ` : ''}
                    {row.language ? `${row.language} · ` : ''}
                    {row.at > 0 ? (
                      <time
                        dateTime={new Date(row.at).toISOString()}
                        title={new Date(row.at).toLocaleString()}
                        className="border-b border-dashed border-border-muted tabular-nums"
                      >
                        {shortAge(row.at)}
                      </time>
                    ) : (
                      'date unknown'
                    )}
                  </span>
                </button>
                {expanded ? (
                  <div className="tal-run__sub-detail">
                    {source === undefined ? (
                      <p>
                        {!failedKeys.has(row.key)
                          ? 'Loading code…'
                          : row.tier === 'local'
                            ? 'This device only keeps the source of the most recent submissions.'
                            : 'That submission’s code could not be loaded.'}
                      </p>
                    ) : (
                      <>
                        {showDiff ? (
                          <SubmissionDiffView
                            baseLabel="Previous run"
                            targetLabel={verdictLabel(verdict)}
                            baseCode={prevCode}
                            targetCode={source}
                          />
                        ) : (
                          <pre>{source}</pre>
                        )}
                        {mismatch ? (
                          <p>
                            Written in {row.language} — the editor is set to {activeLanguage}.
                            Restoring replaces the current draft.
                          </p>
                        ) : null}
                        <div className="tal-run__sub-actions">
                          <button
                            tabIndex={0}
                            type="button"
                            className="tal-run__sub-copy"
                            onClick={() => void handleCopy(row.key, source)}
                            aria-label={
                              copiedKey === row.key
                                ? 'Code copied to clipboard'
                                : 'Copy code to clipboard'
                            }
                          >
                            {copiedKey === row.key ? (
                              <>
                                <CheckIcon className="h-3 w-3 text-good" aria-hidden />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <CopyIcon className="h-3 w-3" aria-hidden />
                                <span>Copy code</span>
                              </>
                            )}
                          </button>
                          {canDiffPrev ? (
                            <button
                              tabIndex={0}
                              type="button"
                              className="tal-run__sub-copy"
                              onClick={() => setDiffKey(showDiff ? null : row.key)}
                            >
                              <GitCompareIcon className="h-3 w-3" aria-hidden />
                              <span>{showDiff ? 'Show code' : 'Diff vs prev'}</span>
                            </button>
                          ) : null}
                          <button
                            tabIndex={0}
                            type="button"
                            className="tal-run__sub-restore"
                            onClick={() =>
                              mismatch && !armed ? setArmedKey(row.key) : onRestore(source)
                            }
                          >
                            {mismatch && armed
                              ? `Restore ${row.language} anyway`
                              : 'Restore into editor'}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
      {/* Wait for the account read before describing where the rows are saved. */}
      {shapeOnlyCases && rows.length > 0 ? (
        <p className="tal-run__hist-empty">
          These checks can confirm output shape only. They cannot verify a correct answer.
        </p>
      ) : null}
      {loading ? null : (
        <p className="tal-run__hist-empty">
          {tier === 'server' ? (
            'Synced to your account — available on any device.'
          ) : canMark && signedIn ? (
            serverReachable ? (
              tier === 'mixed' ? (
                'Showing saved account submissions and recent runs from this device.'
              ) : (
                'Recent runs from this device are not yet in your account history.'
              )
            ) : (
              'Couldn’t reach your account history — showing this device’s runs.'
            )
          ) : planUnresolved ? (
            'Account access could not be confirmed — showing runs from this page.'
          ) : (
            <>
              {tier === 'mixed'
                ? 'Saved account submissions are shown with runs from this page. '
                : 'Runs from this page are available only while it stays open. '}
              {shapeOnlyCases ? (
                'New ungraded runs stay in local Run history.'
              ) : (
                <>
                  Pro saves new submissions across sessions and devices.{' '}
                  <button
                    tabIndex={0}
                    type="button"
                    className="tal-run__hist-signin"
                    onClick={() =>
                      signedIn
                        ? requireAccount()
                        : openAuthDialog({ tab: 'signup', source: 'submissions' })
                    }
                  >
                    {signedIn ? 'Explore Pro' : 'Sign in to explore Pro'}
                  </button>
                  .
                </>
              )}
            </>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * Past graded runs for this problem: verdict, language, when, and the code that
 * was submitted — with a one-click restore back into the editor. Server-backed
 * when the learner is signed in and the backend is reachable; otherwise the
 * device-local run history, labelled as such rather than pretending to be durable.
 */
export function SubmissionHistoryPopover({
  itemId,
  entries,
  shapeOnlyCases = false,
  activeLanguage,
  onRestore,
}: {
  itemId: string;
  entries: RunHistoryEntry[];
  shapeOnlyCases?: boolean;
  /** Language of the editor buffer a restore would overwrite; guards cross-language restores. */
  activeLanguage?: string | undefined;
  onRestore: (code: string) => void;
}) {
  const auth = useAuthOptional();
  const audienceKey = JSON.stringify([
    itemId,
    auth?.userId ?? null,
    auth?.identityEpoch ?? null,
    auth?.isAnonymous ?? null,
    auth?.loading ?? null,
    auth?.authUnavailable ?? null,
    Boolean(auth?.profile),
  ]);
  return (
    <ToolbarPopover
      icon={<ClipboardListIcon aria-hidden />}
      label="Submissions"
      title="Submissions · past full-suite runs for this problem"
      // The badge counts what this device knows without a request; the panel
      // replaces it with the account history once it is opened.
      badge={localSubmissionRows(entries).length}
      wide
    >
      <SubmissionHistoryPanel
        key={audienceKey}
        itemId={itemId}
        entries={entries}
        shapeOnlyCases={shapeOnlyCases}
        activeLanguage={activeLanguage}
        onRestore={onRestore}
      />
    </ToolbarPopover>
  );
}
