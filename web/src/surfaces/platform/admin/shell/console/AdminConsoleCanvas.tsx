import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { LucideIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { AdminConsoleBar } from './AdminConsoleBar';
import { AdminPanelNode } from './AdminPanelNode';
import {
  distinctAdminViews,
  resolveAdminPanelColumns,
  type AdminPanelColumn,
} from './adminConsoleLayout';
import { AdminPanelContext } from './panelContext';
import { useAdminConsoleView } from './useAdminConsoleLayout';
import { dirtyAdminPanelKinds } from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import type { AdminChannelDef, AdminLayoutPreset, AdminPanelNode as AdminNode } from './types';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';

/** Floor for a panel that absorbs leftover height, so a crowded column still shows a list. */
const FILL_PANEL_MIN_PX = 160;
/** Compact cards scale with the viewport while retaining a useful editor/list surface. */
const COMPACT_FILL_PANEL_STYLE = {
  height: '46vh',
  minHeight: '14rem',
  maxHeight: '28rem',
} satisfies CSSProperties;
const COMPACT_GRID_TEMPLATE = 'repeat(auto-fit, minmax(min(100%, 18rem), 1fr))';

function useConsoleContainer() {
  const hostRef = useRef<HTMLDivElement>(null);
  // Only the side of the 1023px threshold is kept: storing the raw width (or
  // height) re-rendered every panel body on each frame of a resize.
  const [widthCompact, setWidthCompact] = useState<boolean | null>(null);
  const [viewportCompact, setViewportCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width: 1023px)');
    const update = () => setViewportCompact(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const element = hostRef.current;
    if (!element) return;
    const update = (next: number) => {
      if (next <= 0) return;
      const nextCompact = next <= 1023;
      setWidthCompact((current) => (current === nextCompact ? current : nextCompact));
    };
    let pendingWidth: number | null = null;
    const measure = () => {
      const width = pendingWidth ?? element.clientWidth;
      pendingWidth = null;
      update(width);
    };
    const frame = createAnimationFrameScheduler(measure);
    frame.schedule();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', frame.schedule);
      return () => {
        window.removeEventListener('resize', frame.schedule);
        frame.cancel();
      };
    }
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width;
      pendingWidth = width ?? null;
      frame.schedule();
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      frame.cancel();
    };
  }, []);

  return {
    hostRef,
    compact: widthCompact ?? viewportCompact,
  };
}

export function adminColumnTemplate(columns: readonly AdminPanelColumn[]): string {
  const weights = columns.map((column) => Math.max(0.1, column.weight));
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  return weights
    .map((weight) => `minmax(15rem, ${Number(((weight / total) * 100).toFixed(4))}fr)`)
    .join(' ');
}

export type AdminConsoleCanvasProps = {
  moduleId: string;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  accent?: string;
  channels: readonly AdminChannelDef[];
  /**
   * The module's views. Presets that only rearrange panels another view already
   * shows are not offered (see `distinctAdminViews`).
   */
  presets: readonly AdminLayoutPreset[];
  defaultPresetId: string;
  renderPanel: (kind: string) => ReactNode;
  barExtra?: ReactNode;
  panelNavigation?: ReactNode;
  /** Channel priority used to sort stable column groups when the desktop grid stacks. */
  compactPanelOrder?: readonly string[];
};

export type AdminPanelSizing = {
  panel: AdminNode;
  /** True when the panel absorbs the column's leftover height instead of hugging its content. */
  fills: boolean;
  /**
   * Share of that leftover height, normalised so a column's filling panels sum
   * to 1. Zero for a panel that hugs its content, which claims no share.
   */
  grow: number;
};

/**
 * Splits a column's height between panels that own a scrolling surface and
 * panels that should simply be as tall as they are.
 *
 * The console used to divide a fixed 48-track grid by channel weight, which
 * meant a panel's height was decided by its neighbours rather than by what was
 * in it — a filter form landed with its Apply button sliced off while the panel
 * under it sat half empty. Content panels now keep their natural height and the
 * column scrolls if they genuinely do not fit.
 *
 * A column that declares no filling panel grows its last one, which is
 * what a single-panel column wants.
 */
export function resolveAdminPanelSizing(
  column: AdminPanelColumn,
  fillKinds: ReadonlySet<string>,
  weightByKind: ReadonlyMap<string, number>,
): AdminPanelSizing[] {
  const declared = column.panels.filter((panel) => fillKinds.has(panel.data.kind));
  const filling = new Set((declared.length ? declared : column.panels.slice(-1)).map((p) => p.id));
  const weightOf = (panel: AdminNode) => Math.max(0.1, weightByKind.get(panel.data.kind) ?? 1);
  // Normalised, because `flex-grow` is a share of the free space rather than a
  // ratio: a lone panel weighted 0.7 would claim 70% of the column and leave the
  // rest as dead space under it.
  const total = column.panels
    .filter((panel) => filling.has(panel.id))
    .reduce((sum, panel) => sum + weightOf(panel), 0);
  return column.panels.map((panel) => {
    const fills = filling.has(panel.id);
    return { panel, fills, grow: fills && total > 0 ? weightOf(panel) / total : 0 };
  });
}

function AdminConsoleCanvasInner({
  moduleId,
  title,
  subtitle,
  icon,
  accent,
  channels,
  presets,
  defaultPresetId,
  renderPanel,
  barExtra,
  panelNavigation,
  compactPanelOrder,
}: AdminConsoleCanvasProps) {
  const runtime = useAppRuntime();
  const { hostRef, compact } = useConsoleContainer();
  const views = useMemo(
    () => distinctAdminViews(presets, defaultPresetId, channels),
    [channels, defaultPresetId, presets],
  );
  const viewIds = useMemo(() => views.map((view) => view.id), [views]);
  const defaultViewId = views.some((view) => view.id === defaultPresetId)
    ? defaultPresetId
    : (views[0]?.id ?? defaultPresetId);
  const [viewId, setViewId] = useAdminConsoleView(moduleId, viewIds, defaultViewId);
  const view = views.find((candidate) => candidate.id === viewId) ?? views[0];
  const columns = useMemo(
    () => (view ? resolveAdminPanelColumns(channels, view) : []),
    [channels, view],
  );
  const displayColumns = useMemo<AdminPanelColumn[]>(() => {
    if (!compact || columns.length <= 1 || !compactPanelOrder?.length) return columns;
    const fallbackRank = compactPanelOrder.length;
    const rank = new Map(compactPanelOrder.map((kind, index) => [kind, index]));
    return columns
      .map((column, columnIndex) => {
        const panels = [...column.panels].sort(
          (left, right) =>
            (rank.get(left.data.kind) ?? fallbackRank) -
            (rank.get(right.data.kind) ?? fallbackRank),
        );
        const columnRank = Math.min(
          ...panels.map((panel) => rank.get(panel.data.kind) ?? fallbackRank + columnIndex),
        );
        return { column: { ...column, panels }, columnIndex, columnRank };
      })
      .sort((left, right) =>
        left.columnRank === right.columnRank
          ? left.columnIndex - right.columnIndex
          : left.columnRank - right.columnRank,
      )
      .map(({ column }) => column);
  }, [columns, compact, compactPanelOrder]);
  const weightByKind = useMemo(
    () => new Map(channels.map((channel) => [channel.kind, channel.weight ?? 1])),
    [channels],
  );
  const fillKinds = useMemo(
    () => new Set(channels.filter((channel) => channel.fill).map((channel) => channel.kind)),
    [channels],
  );
  const sizingByPanelId = useMemo(() => {
    const sizing = new Map<string, AdminPanelSizing>();
    for (const column of columns) {
      for (const panelSizing of resolveAdminPanelSizing(column, fillKinds, weightByKind)) {
        sizing.set(panelSizing.panel.id, panelSizing);
      }
    }
    return sizing;
  }, [columns, fillKinds, weightByKind]);
  const visibleKinds = useMemo(
    () => columns.flatMap((column) => column.panels.map((panel) => panel.data.kind)),
    [columns],
  );
  const labelForKind = useCallback(
    (kind: string) => channels.find((channel) => channel.kind === kind)?.label ?? kind,
    [channels],
  );

  // A panel survives a view switch only when it stays in the same column (the
  // column is its React parent); any other panel remounts and loses its edits,
  // so a switch that would drop unsaved edits asks first.
  const [pending, setPending] = useState<{ viewId: string; dirty: string[] } | null>(null);
  const selectView = useCallback(
    (id: string) => {
      if (id === view?.id) return;
      const target = views.find((candidate) => candidate.id === id);
      if (!target) return;
      const columnOf = (cols: readonly AdminPanelColumn[]) =>
        new Map(
          cols.flatMap((column) => column.panels.map((panel) => [panel.data.kind, column.id])),
        );
      const before = columnOf(columns);
      const after = columnOf(resolveAdminPanelColumns(channels, target));
      const remounted = visibleKinds.filter((kind) => before.get(kind) !== after.get(kind));
      const dirty = dirtyAdminPanelKinds(runtime, remounted);
      if (dirty.length) {
        setPending({ viewId: id, dirty });
        return;
      }
      setViewId(id);
    },
    [channels, columns, runtime, setViewId, view?.id, views, visibleKinds],
  );
  const panelContext = useMemo(() => ({ renderPanel }), [renderPanel]);

  const gridStyle = {
    gridTemplateColumns: compact ? COMPACT_GRID_TEMPLATE : adminColumnTemplate(displayColumns),
    // Desktop pins the single row to the console's height. Left auto, the row
    // takes its max-content size — the filling panels' full content — so the
    // console grew past the viewport instead of scrolling inside its columns.
    // Stacked panels want the opposite: grow, and let the page scroll.
    ...(compact ? {} : { gridTemplateRows: 'minmax(0, 1fr)' }),
  } satisfies CSSProperties;
  const tabsId = 'admin-' + moduleId.replace(/[^a-zA-Z0-9_-]/g, '-') + '-view';
  const tabbed = views.length > 1 && view;
  return (
    <div ref={hostRef} className="admin-console flex h-full min-h-0 flex-col bg-bg">
      <AdminConsoleBar
        tabsId={tabsId}
        title={title}
        {...(subtitle ? { subtitle } : {})}
        {...(icon ? { icon } : {})}
        {...(accent ? { accent } : {})}
        channels={channels}
        views={views}
        viewId={view?.id ?? defaultViewId}
        onViewChange={selectView}
        compact={compact}
        {...(barExtra !== undefined ? { extra: barExtra } : {})}
      />
      {panelNavigation}
      <div
        {...(tabbed
          ? {
              id: tabsId + '-panel-' + view.id,
              role: 'tabpanel',
              'aria-labelledby': tabsId + '-tab-' + view.id,
            }
          : {})}
        className="admin-panel-grid min-h-0 flex-1 overflow-auto p-2 sm:p-3"
      >
        {displayColumns.length ? (
          <AdminPanelContext.Provider value={panelContext}>
            <div
              className={`admin-panel-grid__layout grid min-w-0 gap-2.5 ${compact ? 'min-h-full' : 'h-full'}`}
              style={gridStyle}
            >
              {displayColumns.map((column, columnIndex) => (
                <div
                  key={column.id}
                  // A column scrolls on its own once its content-sized panels
                  // ask for more height than the console has: better one column
                  // scrolling than every panel in the console being sliced.
                  className={`admin-panel-grid__column flex min-h-0 min-w-0 flex-col gap-2.5 ${compact ? '' : 'overflow-y-auto'}`}
                  style={compact ? undefined : { gridColumn: columnIndex + 1 }}
                >
                  {column.panels.map((panel) => {
                    const { fills, grow } = sizingByPanelId.get(panel.id) ?? {
                      fills: false,
                      grow: 0,
                    };
                    return (
                      <div
                        key={panel.id}
                        {...(panelNavigation
                          ? { id: `${moduleId}-panel-${panel.data.kind}`, tabIndex: -1 }
                          : {})}
                        className="admin-panel-grid__slot min-h-0 min-w-0"
                        data-fills={fills ? 'true' : 'false'}
                        style={
                          {
                            ...(fills
                              ? compact
                                ? { flex: `${grow} 1 0%`, ...COMPACT_FILL_PANEL_STYLE }
                                : { flex: `${grow} 1 0%`, minHeight: FILL_PANEL_MIN_PX }
                              : { flex: '0 0 auto' }),
                          } satisfies CSSProperties
                        }
                      >
                        <AdminPanelNode data={panel.data} />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </AdminPanelContext.Provider>
        ) : (
          <div className="mx-auto grid min-h-40 max-w-md place-items-center rounded-xl border border-dashed border-edge bg-[color:color-mix(in_srgb,var(--surface)_60%,transparent)] p-4 text-center">
            <p className="text-sm font-semibold text-ink">Nothing to show in this view</p>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title="Discard unsaved changes?"
        description={`${(pending?.dirty ?? []).map(labelForKind).join(', ') || 'A panel'} ${
          (pending?.dirty.length ?? 0) > 1 ? 'have' : 'has'
        } unsaved changes. Switching views discards the edits.`}
        confirmLabel="Switch view and discard"
        destructive
        onConfirm={() => {
          if (pending) setViewId(pending.viewId);
          setPending(null);
        }}
      />
    </div>
  );
}

export function AdminConsoleCanvas(props: AdminConsoleCanvasProps) {
  return <AdminConsoleCanvasInner key={props.moduleId} {...props} />;
}
