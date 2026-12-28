import { useCallback, useEffect, useState } from 'react';
import { BrainIcon, RefreshCwIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { LoadingLine, btnCls } from '@admin/shell/forms/adminFormUi';
import { fetchMisconceptions, type MisconceptionsResponse } from './misconceptionsApi';

/**
 * Content-QA panel: the most common wrong answers learners give on a problem,
 * clustered. When the pad echoes model is configured they are grouped
 * semantically; otherwise identical answers are grouped by frequency. A
 * dominant cluster usually points at a specific misconception the lesson or
 * distractors should address.
 */
export function MisconceptionPanel({ itemId }: { itemId: string }) {
  const req = useLatestRequest();
  const [state, setState] = useState<
    | { status: 'loading'; itemId: string }
    | { status: 'error'; itemId: string; error: string }
    | { status: 'ready'; itemId: string; data: MisconceptionsResponse }
  >({ status: 'loading', itemId });

  // The panel stays mounted across item selections — only `itemId` changes — so
  // an older response can otherwise paint one item's clusters under another's.
  const load = useCallback(() => {
    const reqId = req.begin();
    setState({ status: 'loading', itemId });
    void fetchMisconceptions(itemId).then((res) => {
      if (!req.isLatest(reqId)) return;
      setState(
        res.ok
          ? { status: 'ready', itemId, data: res.data }
          : { status: 'error', itemId, error: res.error },
      );
    });
  }, [itemId, req]);

  useEffect(load, [load]);

  const currentState = state.itemId === itemId ? state : { status: 'loading' as const, itemId };
  const clusters = currentState.status === 'ready' ? currentState.data.clusters : [];
  const maxCount = clusters.reduce((m, c) => Math.max(m, c.count), 0);

  return (
    <section className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3 text-left">
      <div className="mb-2 flex items-center gap-2">
        <BrainIcon className="h-4 w-4 text-accent" />
        <h3 className="text-sm font-semibold text-ink">Common misconceptions</h3>
        <button
          tabIndex={0}
          type="button"
          className={cn(btnCls, 'ms-auto')}
          onClick={load}
          disabled={currentState.status === 'loading'}
        >
          <RefreshCwIcon
            className={cn('h-3.5 w-3.5', currentState.status === 'loading' && 'animate-spin')}
          />
          Refresh
        </button>
      </div>

      {currentState.status === 'loading' ? <LoadingLine>Mining wrong answers…</LoadingLine> : null}

      {currentState.status === 'ready' ? (
        <p className="mb-2 text-[11px] text-ink3">
          {/* Counts are learners: the API samples one recent wrong answer each. */}
          {currentState.data.policyVersion.includes('echoes')
            ? 'Grouped by meaning'
            : 'Grouped by identical answer'}{' '}
          · one recent wrong answer per learner · 5+ learners per cluster
        </p>
      ) : null}

      {currentState.status === 'error' ? (
        <p role="alert" className="text-xs text-bad">
          {currentState.error}
        </p>
      ) : null}

      {currentState.status === 'ready' && clusters.length === 0 ? (
        <p className="text-xs text-ink3">
          No answer patterns met the five-learner threshold in this sample.
        </p>
      ) : null}

      {currentState.status === 'ready' && clusters.length > 0 ? (
        <ul className="space-y-1.5">
          {clusters.map((cluster) => (
            <li
              key={cluster.clusterId}
              className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--bg)_40%,transparent)] px-2.5 py-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink">
                  {cluster.label}
                </span>
                <span className="shrink-0 text-[11px] tabular-nums text-ink3">
                  {cluster.count} {cluster.count === 1 ? 'learner' : 'learners'}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-edge" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{
                    width: `${maxCount > 0 ? Math.round((cluster.count / maxCount) * 100) : 0}%`,
                  }}
                />
              </div>
              {cluster.examples.length > 1 ? (
                <p className="mt-1 truncate text-[10px] text-ink3">
                  Also: {cluster.examples.slice(1).join(' · ')}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
