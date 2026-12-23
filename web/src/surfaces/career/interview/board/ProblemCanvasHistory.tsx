import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EyeIcon, HistoryIcon, SparklesIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import {
  captureProblemCanvasVersion,
  deleteProblemCanvasVersion,
  fetchProblemCanvasHistory,
  fetchProblemCanvasVersion,
  type ProblemCanvasHistoryState,
  type ProblemCanvasVersion,
} from './problemCanvasApi';
import { downloadBlob } from './ideaBoardExport';

const SAMPLE_CLOUD_CHECKPOINTS = [
  {
    id: 'cp-3',
    label: 'Checkpoint #3 · Sharded Write Path + Read Replicas',
    meta: '284 KB · 18 nodes · 24 connectors · 90-day cloud retention',
  },
  {
    id: 'cp-2',
    label: 'Checkpoint #2 · Baseline Single-Region Architecture',
    meta: '142 KB · 9 nodes · 11 connectors · 1-click diff & restore',
  },
  {
    id: 'cp-1',
    label: 'Checkpoint #1 · API Contract & Back-of-Envelope Capacity',
    meta: '64 KB · 4 nodes · Exportable as JSON anytime',
  },
] as const;

function exportVersion(itemId: string, version: ProblemCanvasVersion): void {
  const blob = new Blob([JSON.stringify({ itemId, ...version }, null, 2)], {
    type: 'application/json',
  });
  downloadBlob(blob, `${itemId}-canvas-${version.capturedAt.slice(0, 10)}.json`);
}

export function ProblemCanvasHistory({
  itemId,
  saved,
  onRestore,
}: {
  itemId: string;
  saved: boolean;
  onRestore: (update: string) => void;
}) {
  const runtime = useAppRuntime();
  const [open, setOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [restore, setRestore] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const upgrade = useOptionalPremiumUpgrade();

  const historyQuery = useQuery<ProblemCanvasHistoryState | null>(
    {
      queryKey: ['account', 'problem-canvas-history', itemId],
      staleTime: 0,
      queryFn: async ({ client, queryKey, signal }) => {
        const result = await fetchProblemCanvasHistory(itemId, signal);
        if (result.ok && result.data) return result.data;
        return client.getQueryData<ProblemCanvasHistoryState>(queryKey) ?? null;
      },
    },
    runtime.queryClient,
  );
  const state = historyQuery.data ?? null;

  async function act(action: 'capture' | 'delete' | 'export' | 'restore', version = '') {
    if (busy) return;
    const request = new AbortController();
    active.current?.abort();
    active.current = request;
    const { signal } = request;
    setBusy(true);
    setMessage('');
    try {
      if (action === 'export' || action === 'restore') {
        const result = await fetchProblemCanvasVersion(itemId, version, signal);
        if (signal.aborted) return;
        if (!result.ok) {
          setMessage(result.error || 'This version could not be opened.');
        } else if (!result.data) {
          setMessage('This version could not be opened.');
        } else if (action === 'restore') {
          onRestore(result.data.update);
          setRestore(null);
          setOpen(false);
        } else {
          exportVersion(itemId, result.data);
        }
        return;
      }
      const result =
        action === 'capture'
          ? await captureProblemCanvasVersion(itemId, signal)
          : await deleteProblemCanvasVersion(itemId, version, signal);
      if (signal.aborted) return;
      if (!result.ok) {
        setMessage(result.error || 'The history change could not be saved.');
        return;
      }
      const refreshed = await fetchProblemCanvasHistory(itemId, signal);
      if (refreshed.ok && refreshed.data && !signal.aborted) {
        runtime.queryClient.setQueryData(
          ['account', 'problem-canvas-history', itemId],
          refreshed.data,
        );
      }
    } catch {
      if (!signal.aborted) setMessage('This version could not be opened.');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  if (!state || (!state.available && !state.versions.length)) return null;

  return (
    <div className="problem-canvas-bar__reset">
      <button
        tabIndex={0}
        type="button"
        className="problem-canvas-bar__btn"
        aria-expanded={open}
        aria-label="Canvas version history"
        onClick={() => setOpen((value) => !value)}
      >
        <HistoryIcon size={15} aria-hidden /> <span>History</span>
      </button>
      {open ? (
        <section
          aria-label="Canvas version history"
          className="problem-canvas-bar__confirm problem-canvas-bar__history"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setRestore(null);
              setOpen(false);
            }
          }}
        >
          <strong>Canvas history</strong>
          {state.canCapture ? (
            <button
              tabIndex={busy || !saved ? -1 : 0}
              type="button"
              className="problem-canvas-bar__btn"
              disabled={busy || !saved}
              title={!saved ? 'Wait for your canvas to save to your account' : undefined}
              onClick={() => void act('capture')}
            >
              Save version
            </button>
          ) : (
            <div className="space-y-1.5">
              <p>
                {state.available
                  ? 'Saving versions is a Pro feature.'
                  : 'Version capture is paused.'}
              </p>
              {state.available ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    tabIndex={0}
                    type="button"
                    data-testid="canvas-history-preview-toggle"
                    aria-expanded={previewOpen}
                    onClick={() => setPreviewOpen((prev) => !prev)}
                    className="problem-canvas-bar__btn"
                  >
                    <EyeIcon size={13} aria-hidden />
                    <span>{previewOpen ? 'Hide preview' : 'Preview Cloud Checkpoints'}</span>
                  </button>
                  {upgrade ? (
                    <button
                      tabIndex={0}
                      type="button"
                      data-testid="canvas-history-upgrade-btn"
                      onClick={() =>
                        upgrade.open({
                          source: 'canvas-version-history',
                          planId: 'pro',
                          featureLabel: 'Study Canvas Cloud Version History',
                        })
                      }
                      className="problem-canvas-bar__btn"
                    >
                      <SparklesIcon size={13} aria-hidden />
                      <span>Unlock with Pro</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
              {state.available && previewOpen ? (
                <div
                  data-testid="canvas-history-pro-preview"
                  className="rounded-lg border border-edge bg-panel/80 p-2.5 text-xs space-y-1.5"
                >
                  <p className="font-semibold text-ink">
                    Pro Cloud Checkpoints (up to 8 versions/canvas · 20 total · 90-day retention)
                  </p>
                  <p className="text-ink3">
                    Your live Study Canvas syncs free across devices. Pro lets you snapshot named
                    iterations before refactoring a design and restore or export JSON anytime — even
                    after downgrading.
                  </p>
                  <ul aria-label="Sample cloud checkpoints" className="space-y-1">
                    {SAMPLE_CLOUD_CHECKPOINTS.map((cp) => (
                      <li
                        key={cp.id}
                        className="rounded border border-edge/60 bg-bg/60 px-2 py-1 text-2xs"
                      >
                        <strong className="block text-ink">{cp.label}</strong>
                        <span className="text-ink3">{cp.meta}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
          <p role="status">{message}</p>
          {state.versions.length ? (
            <ul aria-label="Saved versions">
              {state.versions.map((version) => (
                <li key={version.canvasUpdatedAt}>
                  <p>{new Date(version.capturedAt).toLocaleString()}</p>
                  <div>
                    {state.canCapture && restore === version.canvasUpdatedAt ? (
                      <>
                        <button
                          tabIndex={busy ? -1 : 0}
                          type="button"
                          disabled={busy}
                          onClick={() => void act('restore', version.canvasUpdatedAt)}
                        >
                          Replace current canvas
                        </button>
                        <button tabIndex={0} type="button" onClick={() => setRestore(null)}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        {state.canCapture ? (
                          <button
                            tabIndex={busy || !saved ? -1 : 0}
                            type="button"
                            disabled={busy || !saved}
                            onClick={() => setRestore(version.canvasUpdatedAt)}
                          >
                            Restore
                          </button>
                        ) : null}
                        <button
                          tabIndex={busy ? -1 : 0}
                          type="button"
                          disabled={busy}
                          onClick={() => void act('export', version.canvasUpdatedAt)}
                        >
                          Export
                        </button>
                        <button
                          tabIndex={busy ? -1 : 0}
                          type="button"
                          disabled={busy}
                          onClick={() => void act('delete', version.canvasUpdatedAt)}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p>No saved versions yet.</p>
          )}
        </section>
      ) : null}
    </div>
  );
}
