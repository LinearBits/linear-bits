import { useMemo, useState } from 'react';
import { ChevronRightIcon } from 'lucide-react';
import { Chip } from './Chip';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { focusRing } from './typography';

export type TraceSpanStatus = 'ok' | 'error' | 'unset';

export interface TraceSpan {
  readonly id: string;
  readonly parentId: string | null;
  readonly name: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly status: TraceSpanStatus;
  readonly attributes?: Readonly<Record<string, unknown>> | undefined;
}

export interface FlattenedTraceRow {
  readonly span: TraceSpan;
  readonly depth: number;
  readonly hasChildren: boolean;
  readonly isExpanded: boolean;
}

export function formatTraceDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0ms';
  if (ms < 1) return `${Math.round(ms * 1000)}µs`;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)}s`;
  const mins = Math.floor(ms / 60_000);
  const secs = Math.round((ms % 60_000) / 1000);
  return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
}

export function buildTraceRows(
  spans: readonly TraceSpan[],
  collapsedIds: ReadonlySet<string>,
): { rows: FlattenedTraceRow[]; startMs: number; endMs: number; totalMs: number } {
  const byId = new Map<string, TraceSpan>();
  const childrenOf = new Map<string, string[]>();
  const roots: string[] = [];
  let minStart = Number.POSITIVE_INFINITY;
  let maxEnd = Number.NEGATIVE_INFINITY;

  for (const span of spans) {
    byId.set(span.id, span);
    if (span.startMs < minStart) minStart = span.startMs;
    if (span.endMs > maxEnd) maxEnd = span.endMs;
  }

  for (const span of spans) {
    if (span.parentId && byId.has(span.parentId)) {
      const list = childrenOf.get(span.parentId);
      if (list) list.push(span.id);
      else childrenOf.set(span.parentId, [span.id]);
    } else {
      roots.push(span.id);
    }
  }

  const byStart = (a: string, b: string) => byId.get(a)!.startMs - byId.get(b)!.startMs;
  roots.sort(byStart);
  for (const list of childrenOf.values()) list.sort(byStart);

  const rows: FlattenedTraceRow[] = [];
  const walk = (id: string, depth: number) => {
    const span = byId.get(id)!;
    const children = childrenOf.get(id) ?? [];
    const hasChildren = children.length > 0;
    const isExpanded = hasChildren && !collapsedIds.has(id);
    rows.push({ span, depth, hasChildren, isExpanded });
    if (isExpanded) {
      for (const childId of children) walk(childId, depth + 1);
    }
  };
  for (const rootId of roots) walk(rootId, 0);

  const startMs = Number.isFinite(minStart) ? minStart : 0;
  const endMs = Number.isFinite(maxEnd) ? maxEnd : startMs;
  return { rows, startMs, endMs, totalMs: Math.max(1, endMs - startMs) };
}

const STATUS_BAR: Readonly<Record<TraceSpanStatus, string>> = {
  ok: 'bg-accent',
  error: 'bg-bad',
  unset: 'bg-ink3/60',
};

const STATUS_TONE: Readonly<Record<TraceSpanStatus, 'good' | 'bad' | 'muted'>> = {
  ok: 'good',
  error: 'bad',
  unset: 'muted',
};

export interface TraceWaterfallProps {
  readonly spans: readonly TraceSpan[];
  readonly label?: string | undefined;
  readonly className?: string | undefined;
}

/**
 * TraceWaterfall — dependency-free hierarchical execution/approval/fulfillment
 * waterfall viewer with collapsible spans, proportional timing bars, tick
 * ruler, and inline attribute inspector.
 *
 * Adapted from Supabase `packages/ui-patterns/src/Trace/Waterfall.tsx`,
 * `Bar.tsx`, and `utils.ts` (Apache-2.0).
 */
export function TraceWaterfall({
  spans,
  label = 'Execution trace',
  className,
}: TraceWaterfallProps) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { rows, startMs, totalMs } = useMemo(
    () => buildTraceRows(spans, collapsed),
    [spans, collapsed],
  );

  const selectedSpan = selectedId ? (spans.find((s) => s.id === selectedId) ?? null) : null;

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (spans.length === 0) {
    return (
      <div
        role="status"
        className={cn(
          chromeText.xs,
          'rounded-[var(--radius)] border border-dashed border-border-default bg-surface-75 px-4 py-6 text-center text-ink3',
          className,
        )}
      >
        No trace spans recorded.
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'overflow-hidden rounded-[var(--radius)] border border-border-default bg-surface-100',
        className,
      )}
    >
      <div className="grid grid-cols-[minmax(160px,1fr)_minmax(180px,2fr)] border-b border-border-default bg-surface-200 px-3 py-1.5">
        <span className={cn(chromeText.tight, 'uppercase tracking-wider text-ink3')}>Span</span>
        <div
          aria-hidden="true"
          className={cn(
            chromeText.tight,
            'flex justify-between pe-14 font-mono text-ink3 tabular-nums',
          )}
        >
          <span>0ms</span>
          <span>{formatTraceDuration(totalMs / 2)}</span>
          <span>{formatTraceDuration(totalMs)}</span>
        </div>
      </div>

      <div role="list" aria-label={`${label} spans`} className="divide-y divide-border-default/60">
        {rows.map(({ span, depth, hasChildren, isExpanded }) => {
          const leftPct = Math.max(0, Math.min(100, ((span.startMs - startMs) / totalMs) * 100));
          const widthPct = Math.max(1.5, ((span.endMs - span.startMs) / totalMs) * 100);
          const durationLabel = formatTraceDuration(span.endMs - span.startMs);
          const selected = selectedId === span.id;

          return (
            <div
              key={span.id}
              role="listitem"
              className={cn(
                'grid grid-cols-[minmax(160px,1fr)_minmax(180px,2fr)] items-center gap-2 px-3 py-1.5 transition-colors',
                selected ? 'bg-surface-200' : 'hover:bg-surface-75',
              )}
            >
              <div
                className="flex min-w-0 items-center gap-1"
                style={{ paddingInlineStart: depth * 14 }}
              >
                {hasChildren ? (
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${span.name}`}
                    aria-expanded={isExpanded}
                    onClick={() => toggleCollapse(span.id)}
                    className={cn(
                      focusRing,
                      'inline-flex size-4 shrink-0 items-center justify-center rounded text-ink3 hover:text-ink',
                    )}
                  >
                    <ChevronRightIcon
                      aria-hidden="true"
                      className={cn('size-3 transition-transform', isExpanded && 'rotate-90')}
                    />
                  </button>
                ) : (
                  <span aria-hidden="true" className="size-4 shrink-0" />
                )}
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setSelectedId(selected ? null : span.id)}
                  className={cn(
                    focusRing,
                    chromeText.xs,
                    'min-w-0 flex-1 truncate rounded text-start text-ink',
                  )}
                >
                  {span.name}
                  <span className="sr-only">{`, ${durationLabel}, ${span.status === 'ok' ? 'done' : span.status === 'error' ? 'failed' : 'status unknown'}`}</span>
                </button>
              </div>

              <button
                tabIndex={-1}
                type="button"
                aria-hidden="true"
                onClick={() => setSelectedId(selected ? null : span.id)}
                className={cn(focusRing, 'flex h-5 w-full items-center gap-2 rounded-xs')}
              >
                <span className="relative h-full min-w-0 flex-1 rounded-xs bg-surface-75">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute top-1/2 h-2.5 -translate-y-1/2 rounded-xs',
                      STATUS_BAR[span.status],
                    )}
                    style={{
                      insetInlineStart: `${leftPct}%`,
                      width: `${Math.min(widthPct, 100 - leftPct)}%`,
                    }}
                  />
                </span>
                {/* Own slot so the label never sits on top of (and vanishes into) the bar. */}
                <span
                  className={cn(
                    chromeText.tight,
                    'w-12 shrink-0 text-end font-mono text-ink2 tabular-nums',
                  )}
                >
                  {durationLabel}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {selectedSpan && (
        <div
          role="region"
          aria-label={`Details for ${selectedSpan.name}`}
          className="space-y-2 border-t border-border-default bg-surface-75 px-4 py-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={cn(chromeText.sm, 'font-medium text-ink')}>{selectedSpan.name}</span>
            <div className="flex items-center gap-2">
              <Chip tone={STATUS_TONE[selectedSpan.status]} icon={null}>
                {selectedSpan.status === 'ok'
                  ? 'Done'
                  : selectedSpan.status === 'error'
                    ? 'Failed'
                    : 'Unknown'}
              </Chip>
              <span className={cn(chromeText.xs, 'font-mono text-ink2 tabular-nums')}>
                {formatTraceDuration(selectedSpan.endMs - selectedSpan.startMs)}
              </span>
            </div>
          </div>
          {selectedSpan.attributes && Object.keys(selectedSpan.attributes).length > 0 && (
            <dl className="grid gap-1 sm:grid-cols-2">
              {Object.entries(selectedSpan.attributes).map(([key, val]) => (
                <div key={key} className="flex min-w-0 gap-2 text-xs">
                  <dt className="shrink-0 font-mono text-ink3">{key}</dt>
                  <dd className="min-w-0 truncate font-mono text-ink">
                    {typeof val === 'string' ? val : JSON.stringify(val)}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
