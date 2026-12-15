/**
 * Submission history for one problem, in two tiers.
 *
 * The server tier is durable. The local tier is the current Run page's ring,
 * persisted on this device only when personalization is available. Keep current
 * runs beside server rows until their matching submission id appears; a Free
 * learner never writes the transient run to that server list. Nothing here is
 * completion evidence: a submission row is learner-reported.
 */
import { useEffect, useMemo, useState } from 'react';
import type { SubmissionRecord } from '@/platform/api/submissions';
import type { RunHistoryEntry } from '@/store/persistence/runHistory';
import { submissionsApi, subscribeSubmissionHistory } from './submissionsClient';

type SubmissionTier = 'server' | 'local';

export interface SubmissionRow {
  key: string;
  tier: SubmissionTier;
  /** Server id; absent on local rows, whose code (if any) is already here. */
  id?: string;
  /** Id of a local attempt's matching server row, when one was assigned. */
  submissionId?: string;
  verdict: string;
  language: string;
  passed: number;
  total: number;
  runtimeMs: number;
  at: number;
  code?: string;
}

function serverRow(record: SubmissionRecord): SubmissionRow {
  const at = Date.parse(record.createdAt);
  return {
    key: `server:${record.id}`,
    tier: 'server',
    id: record.id,
    verdict: record.verdict,
    language: record.language,
    passed: record.passed,
    total: record.total,
    runtimeMs: record.runtimeMs,
    // An unreadable timestamp is unknown, not now: dating an old attempt "just
    // now" is exactly the kind of invented figure this workstream removed.
    at: Number.isFinite(at) ? at : 0,
  };
}

/**
 * Graded suite runs recorded on this device, newest first. The source is kept for
 * the newest few rows only (see runHistory's code budget), so an older row is
 * still listed — with its verdict and date — it just has no code to expand.
 */
export function localSubmissionRows(entries: readonly RunHistoryEntry[]): SubmissionRow[] {
  return entries
    .filter((entry) => entry.suite !== undefined)
    .map((entry, index) => ({
      key: `local:${entry.at}:${index}`,
      tier: 'local' as const,
      ...(entry.submissionId ? { submissionId: entry.submissionId } : {}),
      verdict:
        entry.verdict ??
        (entry.status === 'passed'
          ? 'accepted'
          : entry.status === 'ran'
            ? 'unverified'
            : 'wrong-answer'),
      language: entry.lang ?? '',
      passed: entry.suite?.passed ?? 0,
      total: entry.suite?.total ?? 0,
      runtimeMs: entry.ms,
      at: entry.at,
      ...(entry.code !== undefined ? { code: entry.code } : {}),
    }));
}

export function useSubmissionHistory(
  itemId: string,
  localEntries: readonly RunHistoryEntry[],
  { serverEnabled, canSave }: { serverEnabled: boolean; canSave: boolean },
) {
  const [fetched, setFetched] = useState<{
    itemId: string;
    records: SubmissionRecord[] | null;
  } | null>(null);

  useEffect(() => {
    if (!serverEnabled) {
      setFetched(null);
      return;
    }
    let activeRequest: AbortController | undefined;
    const refresh = () => {
      activeRequest?.abort();
      const controller = new AbortController();
      activeRequest = controller;
      void submissionsApi
        .list(itemId, undefined, controller.signal)
        .catch(() => null)
        .then((result) => {
          if (controller.signal.aborted) return;
          setFetched((previous) =>
            result === null && previous?.itemId === itemId ? previous : { itemId, records: result },
          );
        });
    };
    const unsubscribe = subscribeSubmissionHistory(itemId, refresh);
    refresh();
    return () => {
      unsubscribe();
      activeRequest?.abort();
    };
  }, [itemId, serverEnabled]);

  // Rows fetched for the previous problem must not paint under this one while
  // its own request is in flight.
  const current = serverEnabled && fetched?.itemId === itemId ? fetched : null;
  const records = current?.records ?? null;
  const loading = serverEnabled && current === null;
  const local = useMemo(() => localSubmissionRows(localEntries), [localEntries]);
  const { rows, tier } = useMemo(() => {
    if (records === null) return { rows: local, tier: 'local' as const };
    const savedIds = new Set(records.map((record) => record.id));
    const currentPageRuns = local.filter(
      (row) =>
        !canSave ||
        records.length === 0 ||
        (row.submissionId ? !savedIds.has(row.submissionId) : row.verdict === 'unverified'),
    );
    const saved = records.map(serverRow);
    const rows = [...currentPageRuns, ...saved].sort((a, b) => b.at - a.at);
    const tier =
      currentPageRuns.length > 0 && saved.length > 0
        ? ('mixed' as const)
        : saved.length > 0
          ? ('server' as const)
          : ('local' as const);
    return { rows, tier };
  }, [canSave, local, records]);

  return { rows, tier, loading, serverReachable: records !== null };
}
