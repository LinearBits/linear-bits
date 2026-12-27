import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2Icon, CircleIcon, CircleDotIcon, ZoomInIcon, ZoomOutIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { getBrowseItemsForCategory } from '@/content/browse';
import { FLAGSHIP_SHEETS, flagshipSheetById } from '@/content/flagshipSheets';
import type { Item } from '@/content/types';
import {
  buildSkillRoadmap,
  relatedRoadmapNodeIds,
  ROADMAP_NODE_SPECS,
  type RoadmapNodeLayout,
} from '@/domain/learn/skillRoadmap';
import { useSyncedStudyLists } from '@/hooks/useStudyListsSync';
import { cn } from '@/lib/utils/cn';
import { recordGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { useLearningStateResolver } from '@/store/study';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { RoadmapTopicDrawer } from './RoadmapTopicDrawer';

export interface SkillRoadmapViewProps {
  onOpenProblem: (itemId: string) => void;
  onOpenCourse?: (categoryId: string) => void;
  /** Compact mode when hosted inside the CourseAtlas stage (which owns the header bar). */
  embedded?: boolean;
  /** Optional set of topic IDs to highlight in context (e.g. Data Structures or Algorithms). */
  focusNodeIds?: ReadonlySet<string> | null;
  /** Label for the focused subset toggle, e.g. "Data Structures". */
  focusLabel?: string;
  /** Optional topic ID requested externally (e.g. jumping from Pattern Flowchart). */
  initialSelectedNodeId?: string | null;
  /** Called when the externally requested selection has been consumed or cleared. */
  onSelectedNodeChange?: (nodeId: string | null) => void;
}

const SHEET_OPTIONS = [
  { id: 'all', label: 'Full catalog' },
  ...FLAGSHIP_SHEETS.map((s) => ({ id: s.id, label: s.label })),
] as const;

export function SkillRoadmapView({
  onOpenProblem,
  onOpenCourse,
  embedded = false,
  focusNodeIds = null,
  focusLabel,
  initialSelectedNodeId = null,
  onSelectedNodeChange,
}: SkillRoadmapViewProps) {
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  const verdictFor = useCatalogItemVerdict();
  const { lists } = useSyncedStudyLists();

  const [sheetFilter, setSheetFilter] = useState<string>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(initialSelectedNodeId);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [highlightFocusOnly, setHighlightFocusOnly] = useState(true);
  const [zoom, setZoom] = useState(1);
  const canvasScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialSelectedNodeId) {
      setSelectedNodeId(initialSelectedNodeId);
    }
  }, [initialSelectedNodeId]);

  const selectNode = useCallback(
    (next: string | null) => {
      setSelectedNodeId(next);
      onSelectedNodeChange?.(next);
    },
    [onSelectedNodeChange],
  );

  const { itemsByCategory, solvedIds, attemptedIds } = useMemo(() => {
    const map = new Map<string, Item[]>();
    const solved = new Set<string>();
    const attempted = new Set<string>();
    for (const spec of ROADMAP_NODE_SPECS) {
      const problems = getBrowseItemsForCategory(spec.id, catalog).filter(
        (item) => item.kind === 'problem',
      );
      map.set(spec.id, problems);
      for (const item of problems) {
        const st = learningStateFor(item);
        if (st.completed || st.mastered) solved.add(item.id);
        else if (st.attempted || st.status === 'in-progress') attempted.add(item.id);
      }
    }
    return { itemsByCategory: map, solvedIds: solved, attemptedIds: attempted };
  }, [catalog, learningStateFor]);

  // A custom list is chosen in the select, so no tab matches it.
  const sheetTabSelected = SHEET_OPTIONS.some((opt) => opt.id === sheetFilter);

  const sheetItemIds = useMemo<ReadonlySet<string> | null>(() => {
    if (sheetFilter === 'all') return null;
    const flagship = flagshipSheetById(sheetFilter);
    if (flagship) return new Set(flagship.itemIds);
    const custom = lists.find((l) => l.id === sheetFilter);
    if (custom) return new Set(custom.itemIds);
    return null;
  }, [lists, sheetFilter]);

  const graph = useMemo(
    () => buildSkillRoadmap({ itemsByCategory, solvedIds, attemptedIds, sheetItemIds }),
    [attemptedIds, itemsByCategory, sheetItemIds, solvedIds],
  );

  // Center the horizontally scrollable DAG when narrower than the graph (e.g. mobile),
  // so the root node ("Arrays & Two Pointers") starts in view instead of blank left margin.
  useEffect(() => {
    const el = canvasScrollRef.current;
    if (!el) return;
    const overflow = el.scrollWidth - el.clientWidth;
    if (overflow > 0) el.scrollLeft = Math.round(overflow / 2);
  }, [graph.width, zoom, sheetFilter]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId],
  );

  const activeFocusId = hoveredNodeId ?? selectedNodeId;
  const related = useMemo(
    () => (activeFocusId ? relatedRoadmapNodeIds(activeFocusId, graph.nodes) : null),
    [activeFocusId, graph.nodes],
  );

  const trackScoped = Boolean(focusNodeIds && focusNodeIds.size > 0 && highlightFocusOnly);

  const openFromNode = useCallback(
    (node: RoadmapNodeLayout, itemId: string) => {
      recordGalleryPagerSession({
        itemIds: node.items.map((it) => it.id),
        filterDescription: `Roadmap · ${node.label}`,
        scope: `roadmap:${node.id}`,
      });
      onOpenProblem(itemId);
    },
    [onOpenProblem],
  );

  const startTopic = useCallback(
    (node: RoadmapNodeLayout) => {
      const next =
        node.items.find((it) => !solvedIds.has(it.id) && !verdictFor(it.id).locked) ??
        node.items.find((it) => !solvedIds.has(it.id)) ??
        node.items[0];
      if (next) openFromNode(node, next.id);
    },
    [openFromNode, solvedIds, verdictFor],
  );

  const pct =
    graph.totalProblems > 0 ? Math.round((graph.solvedProblems / graph.totalProblems) * 100) : 0;
  const recommendedNode = graph.recommendedNodeId
    ? (graph.nodes.find((n) => n.id === graph.recommendedNodeId) ?? null)
    : null;

  return (
    <div
      data-testid="skill-roadmap-view"
      className={cn(
        'mx-auto w-full space-y-3',
        embedded ? 'max-w-[1200px] px-4 py-4 sm:px-6' : 'max-w-7xl px-4 py-5 sm:px-6',
      )}
    >
      {!embedded ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border-default bg-surface-100 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-0.5">
            <h2 className="m-0 text-base font-semibold tracking-tight text-ink">DSA Skill Map</h2>
            <p className="m-0 text-xs text-ink2">
              Hover any topic to trace prerequisites. Select a node to inspect lessons and problems.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[150px] space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="text-ink3">Mastery</span>
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {graph.solvedProblems}/{graph.totalProblems} ({pct}%)
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-200" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-accent transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
            {recommendedNode ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => selectNode(recommendedNode.id)}
                className="atlas-btn atlas-btn--primary"
              >
                Next: {recommendedNode.label}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {focusNodeIds && focusNodeIds.size > 0 && focusLabel ? (
            <div
              className="inline-flex items-center rounded-md border border-border-default bg-surface-100 p-0.5"
              role="group"
              aria-label="Map scope"
            >
              <button
                tabIndex={0}
                type="button"
                aria-pressed={highlightFocusOnly}
                onClick={() => setHighlightFocusOnly(true)}
                className={cn(
                  'rounded px-2 py-1 text-xs font-medium transition',
                  highlightFocusOnly ? 'bg-surface-200 text-ink' : 'text-ink3 hover:text-ink',
                )}
              >
                {focusLabel}
              </button>
              <button
                tabIndex={0}
                type="button"
                aria-pressed={!highlightFocusOnly}
                onClick={() => setHighlightFocusOnly(false)}
                className={cn(
                  'rounded px-2 py-1 text-xs font-medium transition',
                  !highlightFocusOnly ? 'bg-surface-200 text-ink' : 'text-ink3 hover:text-ink',
                )}
              >
                All DSA
              </button>
            </div>
          ) : null}

          <div
            className="flex flex-wrap items-center gap-1"
            role="tablist"
            aria-label="Roadmap sheet filter"
            onKeyDown={(event) =>
              rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })
            }
          >
            {SHEET_OPTIONS.map((opt, index) => (
              <button
                tabIndex={opt.id === sheetFilter || (index === 0 && !sheetTabSelected) ? 0 : -1}
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={sheetFilter === opt.id}
                onClick={() => {
                  setSheetFilter(opt.id);
                  selectNode(null);
                }}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs font-medium transition',
                  sheetFilter === opt.id
                    ? 'border-border-stronger bg-surface-200 text-ink'
                    : 'border-transparent bg-transparent text-ink2 hover:bg-surface-100 hover:text-ink',
                )}
              >
                {opt.label}
              </button>
            ))}
            {lists.length > 0 ? (
              <select
                aria-label="Filter roadmap by custom list"
                value={lists.some((l) => l.id === sheetFilter) ? sheetFilter : ''}
                onChange={(e) => {
                  if (e.target.value) {
                    setSheetFilter(e.target.value);
                    selectNode(null);
                  }
                }}
                className="rounded-md border border-border-default bg-surface-100 px-2 py-1 text-xs text-ink2 outline-none focus:border-accent"
              >
                <option value="">My lists ({lists.length})…</option>
                {lists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.title} ({list.itemIds.length})
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden items-center gap-3 pr-2 text-[11px] text-ink3 md:flex">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2Icon className="h-3 w-3 text-good" aria-hidden="true" />
              Mastered
            </span>
            <span className="inline-flex items-center gap-1">
              <CircleDotIcon className="h-3 w-3 text-accent" aria-hidden="true" />
              Next / Active
            </span>
            <span className="inline-flex items-center gap-1">
              <CircleIcon className="h-3 w-3 text-ink3" aria-hidden="true" />
              To do
            </span>
          </div>
          <div className="inline-flex items-center rounded-md border border-border-default bg-surface-100">
            <button
              tabIndex={0}
              type="button"
              aria-label="Zoom out roadmap"
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
              className="p-1.5 text-ink2 transition hover:bg-surface-200 hover:text-ink"
            >
              <ZoomOutIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setZoom(1)}
              className="border-x border-border-muted px-2 py-1 font-mono text-[11px] tabular-nums text-ink2 transition hover:bg-surface-200 hover:text-ink"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-label="Zoom in roadmap"
              onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.1).toFixed(2))))}
              className="p-1.5 text-ink2 transition hover:bg-surface-200 hover:text-ink"
            >
              <ZoomInIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {graph.nodes.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-default bg-surface-100 p-10 text-center text-xs text-ink3">
          No roadmap problems match this filter yet. Try switching to Full catalog.
        </div>
      ) : (
        <div
          ref={canvasScrollRef}
          className="overflow-x-auto rounded-lg border border-border-default bg-surface-75 p-3"
        >
          <div
            className="relative mx-auto origin-top"
            style={{ width: graph.width * zoom, height: graph.height * zoom }}
          >
            <div
              className="relative origin-top-left"
              style={{ width: graph.width, height: graph.height, transform: `scale(${zoom})` }}
            >
              <svg
                width={graph.width}
                height={graph.height}
                className="pointer-events-none absolute inset-0"
                aria-hidden="true"
              >
                <defs>
                  <marker
                    id="roadmap-arrow-muted"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="5.5"
                    markerHeight="5.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--border-stronger)" />
                  </marker>
                  <marker
                    id="roadmap-arrow-accent"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="5.5"
                    markerHeight="5.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--accent)" />
                  </marker>
                </defs>
                {graph.edges.map((edge) => {
                  const isFocusHighlighted =
                    Boolean(activeFocusId) &&
                    (edge.from === activeFocusId ||
                      edge.to === activeFocusId ||
                      (related?.ancestors.has(edge.from) &&
                        (related.ancestors.has(edge.to) || edge.to === activeFocusId)));
                  const touchesTrack =
                    !trackScoped ||
                    (Boolean(focusNodeIds?.has(edge.from)) && Boolean(focusNodeIds?.has(edge.to)));
                  const isDimmed = activeFocusId
                    ? !isFocusHighlighted
                    : trackScoped && !touchesTrack;
                  return (
                    <path
                      key={edge.id}
                      d={edge.path}
                      fill="none"
                      stroke={isFocusHighlighted ? 'var(--accent)' : 'var(--border-stronger)'}
                      strokeWidth={isFocusHighlighted ? 2 : 1.25}
                      markerEnd={
                        isFocusHighlighted
                          ? 'url(#roadmap-arrow-accent)'
                          : 'url(#roadmap-arrow-muted)'
                      }
                      className={cn('transition-all duration-150', isDimmed && 'opacity-20')}
                    />
                  );
                })}
              </svg>

              {graph.nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                const isInFocusedTrack = !trackScoped || Boolean(focusNodeIds?.has(node.id));
                const isRelated = activeFocusId
                  ? node.id === activeFocusId ||
                    Boolean(related?.ancestors.has(node.id)) ||
                    Boolean(related?.descendants.has(node.id))
                  : isInFocusedTrack;
                const nodePct = node.total > 0 ? Math.round((node.solved / node.total) * 100) : 0;

                return (
                  <button
                    tabIndex={0}
                    key={node.id}
                    type="button"
                    data-testid={`roadmap-node-${node.id}`}
                    aria-pressed={isSelected}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                    onFocus={() => setHoveredNodeId(node.id)}
                    onBlur={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                    onClick={() => selectNode(node.id)}
                    style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
                    className={cn(
                      'group absolute flex flex-col justify-between overflow-hidden rounded-lg border p-2.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      !isRelated
                        ? 'border-border-muted bg-studio [&>*]:opacity-35'
                        : isSelected
                          ? 'border-accent bg-surface-100 ring-1 ring-accent'
                          : node.status === 'mastered'
                            ? 'border-good/50 bg-surface-100 hover:border-good'
                            : node.status === 'recommended'
                              ? 'border-accent/60 bg-surface-100 hover:border-accent'
                              : 'border-border-default bg-surface-100 hover:border-border-control-hover',
                    )}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                        {node.label}
                      </span>
                      {node.status === 'mastered' ? (
                        <CheckCircle2Icon
                          className="h-3.5 w-3.5 shrink-0 text-good"
                          aria-label="Mastered"
                        />
                      ) : node.status === 'recommended' ? (
                        <span className="shrink-0 rounded bg-accentbg px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wide text-accent">
                          Next
                        </span>
                      ) : node.status === 'in-progress' ? (
                        <CircleDotIcon
                          className="h-3.5 w-3.5 shrink-0 text-accent"
                          aria-label="In progress"
                        />
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5 font-mono tabular-nums text-ink3">
                        {node.difficulty.Easy.total > 0 ? (
                          <span>
                            E {node.difficulty.Easy.solved}/{node.difficulty.Easy.total}
                          </span>
                        ) : null}
                        {node.difficulty.Medium.total > 0 ? (
                          <span>
                            M {node.difficulty.Medium.solved}/{node.difficulty.Medium.total}
                          </span>
                        ) : null}
                        {node.difficulty.Hard.total > 0 ? (
                          <span>
                            H {node.difficulty.Hard.solved}/{node.difficulty.Hard.total}
                          </span>
                        ) : null}
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-ink2">
                        {node.solved}/{node.total}
                      </span>
                    </div>

                    <div
                      className="h-1 w-full overflow-hidden rounded-full bg-surface-200"
                      aria-hidden="true"
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          node.status === 'mastered' ? 'bg-good' : 'bg-accent',
                        )}
                        style={{ width: `${nodePct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {selectedNode ? (
        <RoadmapTopicDrawer
          key={selectedNode.id}
          node={selectedNode}
          allNodes={graph.nodes}
          solvedIds={solvedIds}
          attemptedIds={attemptedIds}
          onClose={() => selectNode(null)}
          onSelectNode={selectNode}
          onOpenProblem={openFromNode}
          onStartTopic={startTopic}
          {...(onOpenCourse ? { onOpenCourse } : {})}
        />
      ) : null}
    </div>
  );
}
