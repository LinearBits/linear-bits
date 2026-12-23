import {
  useState,
  useRef,
  useCallback,
  useEffect,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { XIcon, ChevronDownIcon, ArrowLeftRightIcon, PanelsTopLeftIcon } from 'lucide-react';
import {
  useMultiScratchColumnIds,
  useColumnCount,
  useColumnWidths,
  useMultiScratches,
  openInPane,
  closeColumn,
  setColumnWidths,
  resetColumnWidths,
  swapColumns,
} from '@/store/persistence/multiScratchStore';
import { SCRATCH_VIEW_KEYS, scratchViewId } from '@/store/persistence/scratchViews';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { ScratchTabIcon, resolveScratchTab, scratchTabTitle, type ScratchTab } from './scratchTabs';
import { useOptionalScratchActions, useScratchFocusedPane } from './scratchWorkspaceContext';
import { firstMenuItem, onMenuArrowKeys } from './menuKeys';

interface ScratchMultiColumnStageProps {
  renderTab: (tab: ScratchTab) => ReactNode;
}

const PANE_THEMES = ['scratch-pane--1', 'scratch-pane--2', 'scratch-pane--3'] as const;

function EmptyStage() {
  return (
    <div className="scratch-studio__empty" role="status">
      <PanelsTopLeftIcon aria-hidden="true" />
      <p>Pick a pad or a library view from the navigator.</p>
    </div>
  );
}

/**
 * One to three panes side by side; each pane holds a tab — a pad or a library
 * view. The pane the learner last worked in is the focused one: the navigator
 * opens there, and the workspace bar names it.
 */
export function ScratchMultiColumnStage({ renderTab }: ScratchMultiColumnStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const actions = useOptionalScratchActions();
  const gate = useFeatureGate();
  const scratches = useMultiScratches();
  const columnIds = useMultiScratchColumnIds();
  const columnCount = useColumnCount();
  const columnWidths = useColumnWidths();
  const focusedPane = Math.min(useScratchFocusedPane(), Math.max(columnIds.length - 1, 0));
  const setFocusedPane = actions?.setFocusedPane;

  // Closing or swapping a pane removes or moves the focused button; land the
  // keyboard on the pane that now holds the learner's place.
  const focusPaneSoon = (pane: number, control?: string) => {
    window.requestAnimationFrame(() => {
      const root = containerRef.current;
      const target =
        (control ? root?.querySelector<HTMLElement>(control) : null) ??
        root?.querySelector<HTMLElement>(`[data-pane-index="${pane}"]`);
      target?.focus();
    });
  };

  const [activeResizer, setActiveResizer] = useState<number | null>(null);
  const [activeMenuCol, setActiveMenuCol] = useState<number | null>(null);
  // An unmount mid-drag must still drop the window listeners and body styles.
  const endResizeRef = useRef<(() => void) | null>(null);
  useEffect(() => () => endResizeRef.current?.(), []);

  // Close pane dropdown on outside click
  useEffect(() => {
    if (activeMenuCol === null) return;
    const trigger = () =>
      containerRef.current?.querySelector<HTMLElement>(
        `[data-pane-menu-trigger="${activeMenuCol}"]`,
      );
    firstMenuItem(
      containerRef.current?.querySelector<HTMLElement>(`[data-pane-menu="${activeMenuCol}"]`) ??
        null,
    )?.focus();
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-scratch-dropdown="true"]')) return;
      setActiveMenuCol(null);
    };
    // The drawer closes on Escape too; an open pane menu takes this one.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      trigger()?.focus();
      setActiveMenuCol(null);
    };
    window.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [activeMenuCol]);

  const adjustColumnWidth = useCallback(
    (dividerIndex: number, deltaPercent: number) => {
      if (columnCount === 2) {
        const w0 = columnWidths[0] ?? 50;
        const newW0 = Math.min(Math.max(w0 + deltaPercent, 15), 85);
        setColumnWidths([Number(newW0.toFixed(2)), Number((100 - newW0).toFixed(2))]);
      } else if (columnCount === 3) {
        const w0 = columnWidths[0] ?? 33.33;
        const w1 = columnWidths[1] ?? 33.33;
        const w2 = columnWidths[2] ?? 33.34;
        if (dividerIndex === 0) {
          const combined = w0 + w1;
          const newW0 = Math.min(Math.max(w0 + deltaPercent, 15), combined - 15);
          setColumnWidths([
            Number(newW0.toFixed(2)),
            Number((combined - newW0).toFixed(2)),
            Number(w2.toFixed(2)),
          ]);
        } else if (dividerIndex === 1) {
          const combined = w1 + w2;
          const newW1 = Math.min(Math.max(w1 + deltaPercent, 15), combined - 15);
          setColumnWidths([
            Number(w0.toFixed(2)),
            Number(newW1.toFixed(2)),
            Number((combined - newW1).toFixed(2)),
          ]);
        }
      }
    },
    [columnCount, columnWidths],
  );

  const handleStartResize = useCallback(
    (dividerIndex: number, startClientX: number) => {
      if (!containerRef.current) return;
      endResizeRef.current?.();

      const containerWidth = containerRef.current.getBoundingClientRect().width;
      const startX = startClientX;
      const initialWidths = [...columnWidths];
      setActiveResizer(dividerIndex);

      if (typeof document !== 'undefined') {
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'col-resize';
      }

      let pendingClientX: number | null = null;
      let rafId: number | null = null;

      const updateWidth = (clientX: number) => {
        const deltaPx = clientX - startX;
        const deltaPercent = (deltaPx / containerWidth) * 100;

        if (columnCount === 2) {
          const w0 = initialWidths[0] ?? 50;
          const newW0 = Math.min(Math.max(w0 + deltaPercent, 15), 85);
          const newW1 = 100 - newW0;
          setColumnWidths([Number(newW0.toFixed(2)), Number(newW1.toFixed(2))]);
        } else if (columnCount === 3) {
          const w0 = initialWidths[0] ?? 33.33;
          const w1 = initialWidths[1] ?? 33.33;
          const w2 = initialWidths[2] ?? 33.34;

          if (dividerIndex === 0) {
            const combined = w0 + w1;
            const newW0 = Math.min(Math.max(w0 + deltaPercent, 15), combined - 15);
            const newW1 = combined - newW0;
            setColumnWidths([
              Number(newW0.toFixed(2)),
              Number(newW1.toFixed(2)),
              Number(w2.toFixed(2)),
            ]);
          } else if (dividerIndex === 1) {
            const combined = w1 + w2;
            const newW1 = Math.min(Math.max(w1 + deltaPercent, 15), combined - 15);
            const newW2 = combined - newW1;
            setColumnWidths([
              Number(w0.toFixed(2)),
              Number(newW1.toFixed(2)),
              Number(newW2.toFixed(2)),
            ]);
          }
        }
      };

      const scheduleWidth = (clientX: number) => {
        pendingClientX = clientX;
        if (rafId !== null) return;
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (pendingClientX !== null) {
            const x = pendingClientX;
            pendingClientX = null;
            updateWidth(x);
          }
        });
      };

      const onMouseMove = (moveEvent: MouseEvent) => scheduleWidth(moveEvent.clientX);
      const onTouchMove = (moveEvent: TouchEvent) => {
        if (moveEvent.touches[0]) scheduleWidth(moveEvent.touches[0].clientX);
      };

      const cleanup = () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (pendingClientX !== null) {
          const x = pendingClientX;
          pendingClientX = null;
          updateWidth(x);
        }
        endResizeRef.current = null;
        setActiveResizer(null);
        if (typeof document !== 'undefined') {
          document.body.style.userSelect = '';
          document.body.style.cursor = '';
        }
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', cleanup);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', cleanup);
        window.removeEventListener('touchcancel', cleanup);
      };

      endResizeRef.current = cleanup;
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', cleanup);
      window.addEventListener('touchmove', onTouchMove, { passive: true });
      window.addEventListener('touchend', cleanup);
      window.addEventListener('touchcancel', cleanup);
    },
    [columnCount, columnWidths],
  );

  const panes = columnIds
    .map((id) => resolveScratchTab(id, scratches))
    .filter((tab): tab is ScratchTab => tab !== null);
  const views = SCRATCH_VIEW_KEYS.filter(
    (view) =>
      (view !== 'rooms' || gate(['memory_rooms'])) && (view !== 'comments' || gate(['orbit'])),
  );

  if (panes.length === 0) {
    return (
      <div className="scratch-studio__split-stage" ref={containerRef}>
        <EmptyStage />
      </div>
    );
  }
  // One structure for one to three panes, each keyed by its tab, so adding or
  // closing a pane never remounts what another pane is showing (a draft in
  // Problem notes, a code pad's run state).
  const multi = columnCount > 1 && panes.length > 1;

  return (
    <div
      ref={containerRef}
      data-testid={multi ? 'scratch-multi-column-stage' : undefined}
      className={`scratch-studio__split-stage${multi ? '' : ' scratch-studio__split-stage--single'}`}
    >
      {panes.map((tab, colIdx) => {
        const width = multi ? (columnWidths[colIdx] ?? 100 / columnCount) : 100;
        const isLastCol = colIdx === panes.length - 1;
        const title = scratchTabTitle(tab);
        const shownElsewhere = (id: string) => columnIds.includes(id) && id !== tab.id;
        const pickPads = scratches.filter((s) => !s.archived && !shownElsewhere(s.id));
        const pickViews = views.filter((view) => !shownElsewhere(scratchViewId(view)));
        // An older layout could fill extra panes with the first scratch, so one
        // id can sit in two panes; only the first keeps the bare id as its key.
        const repeat = panes.findIndex((p) => p.id === tab.id) !== colIdx;
        const focused = colIdx === focusedPane;

        return (
          <section
            key={!repeat ? tab.id : `${tab.id}:col-${colIdx}`}
            className={`scratch-studio__pane ${PANE_THEMES[colIdx]}`}
            data-focused={multi && focused ? 'true' : undefined}
            data-pane-focused={focused ? 'true' : undefined}
            data-pane-index={colIdx}
            tabIndex={-1}
            style={{ '--scratch-pane-width': `${width}%` } as CSSProperties}
            // One pane is just the stage: the view inside names itself, and a
            // second landmark with the same name would only repeat it.
            {...(multi ? { 'aria-label': `Pane ${colIdx + 1}: ${title}` } : {})}
            onPointerDownCapture={() => setFocusedPane?.(colIdx)}
            onFocusCapture={() => setFocusedPane?.(colIdx)}
          >
            {multi ? (
              <div className="scratch-pane__head">
                <div className="scratch-pane__title">
                  <span className="scratch-pane__badge" aria-hidden="true">
                    {colIdx + 1}
                  </span>
                  <ScratchTabIcon tab={tab} className="h-3 w-3" />
                  <span className="scratch-pane__name" title={title}>
                    {title}
                  </span>
                </div>

                <div className="scratch-pane__tools">
                  {/* Switcher dropdown */}
                  <div className="relative" data-scratch-dropdown="true">
                    <button
                      tabIndex={0}
                      type="button"
                      title={`Show something else in pane ${colIdx + 1}`}
                      aria-label={`Switch tab in pane ${colIdx + 1}`}
                      aria-haspopup="menu"
                      aria-expanded={activeMenuCol === colIdx}
                      data-pane-menu-trigger={colIdx}
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveMenuCol(activeMenuCol === colIdx ? null : colIdx);
                      }}
                      className="scratch-pane__tool scratch-pane__tool--text"
                    >
                      <span className="scratch-pane__tool-label">Switch</span>
                      <ChevronDownIcon aria-hidden="true" />
                    </button>

                    {activeMenuCol === colIdx ? (
                      <div
                        className="scratch-pane__menu"
                        role="menu"
                        aria-label={`Show in pane ${colIdx + 1}`}
                        data-pane-menu={colIdx}
                        onKeyDown={onMenuArrowKeys}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div role="group" aria-label="Library">
                          <p className="scratch-pane__menu-heading" aria-hidden="true">
                            Library
                          </p>
                          {pickViews.map((view) => {
                            const id = scratchViewId(view);
                            const option = resolveScratchTab(id, scratches)!;
                            return (
                              <button
                                tabIndex={0}
                                key={id}
                                type="button"
                                role="menuitem"
                                aria-current={id === tab.id ? 'true' : undefined}
                                onClick={() => {
                                  openInPane(colIdx, id);
                                  setFocusedPane?.(colIdx);
                                  setActiveMenuCol(null);
                                  focusPaneSoon(colIdx);
                                }}
                                className="scratch-pane__menu-item"
                              >
                                <ScratchTabIcon tab={option} className="h-3 w-3" />
                                <span>{scratchTabTitle(option)}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div role="group" aria-label="Pads">
                          <p className="scratch-pane__menu-heading" aria-hidden="true">
                            Pads
                          </p>
                          {pickPads.map((s) => (
                            <button
                              tabIndex={0}
                              key={s.id}
                              type="button"
                              role="menuitem"
                              aria-current={s.id === tab.id ? 'true' : undefined}
                              onClick={() => {
                                openInPane(colIdx, s.id);
                                setFocusedPane?.(colIdx);
                                setActiveMenuCol(null);
                                focusPaneSoon(colIdx);
                              }}
                              className="scratch-pane__menu-item"
                            >
                              <ScratchTabIcon
                                tab={{ kind: 'pad', id: s.id, scratch: s }}
                                className="h-3 w-3"
                              />
                              <span>{s.title}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {!isLastCol ? (
                    <button
                      tabIndex={0}
                      type="button"
                      title={`Swap pane ${colIdx + 1} with pane ${colIdx + 2}`}
                      aria-label={`Swap pane ${colIdx + 1} with pane ${colIdx + 2}`}
                      onClick={() => {
                        swapColumns(colIdx, colIdx + 1);
                        setFocusedPane?.(colIdx);
                        focusPaneSoon(
                          colIdx,
                          `[aria-label="Swap pane ${colIdx + 1} with pane ${colIdx + 2}"]`,
                        );
                      }}
                      className="scratch-pane__tool"
                    >
                      <ArrowLeftRightIcon aria-hidden="true" />
                    </button>
                  ) : null}

                  <button
                    tabIndex={0}
                    type="button"
                    title={`Close pane ${colIdx + 1}`}
                    aria-label={`Close pane ${colIdx + 1}`}
                    onClick={() => {
                      closeColumn(colIdx);
                      focusPaneSoon(Math.max(0, colIdx - 1));
                    }}
                    className="scratch-pane__tool"
                  >
                    <XIcon aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : null}

            <div className="scratch-pane__body">{renderTab(tab)}</div>

            {/* Draggable Divider Handle (if not the last column) */}
            {multi && !isLastCol ? (
              <div
                role="separator"
                aria-orientation="vertical"
                tabIndex={0}
                title="Drag to resize panes · Double-click to equalize"
                aria-label={`Resize between pane ${colIdx + 1} and pane ${colIdx + 2}`}
                aria-valuenow={Math.round(width)}
                aria-valuemin={15}
                aria-valuemax={85}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleStartResize(colIdx, e.clientX);
                }}
                onTouchStart={(e) => {
                  if (e.touches[0]) {
                    handleStartResize(colIdx, e.touches[0].clientX);
                  }
                }}
                onDoubleClick={() => resetColumnWidths()}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 6 : 2;
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    adjustColumnWidth(colIdx, -step);
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    adjustColumnWidth(colIdx, step);
                  } else if (e.key === 'Enter' || e.key === 'Home' || e.key === 'End') {
                    e.preventDefault();
                    resetColumnWidths();
                  }
                }}
                className={`scratch-col-divider absolute top-0 bottom-0 -right-1 z-30 w-2 cursor-col-resize flex items-center justify-center transition-all outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  activeResizer === colIdx
                    ? 'bg-accent/40 shadow-sm'
                    : 'hover:bg-accent/20 bg-transparent'
                }`}
              >
                <div
                  className={`h-full w-[2px] transition-colors ${
                    activeResizer === colIdx ? 'bg-accent' : 'bg-edge/80 hover:bg-accent/80'
                  }`}
                />
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
