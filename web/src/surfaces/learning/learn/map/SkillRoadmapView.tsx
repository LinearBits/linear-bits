import { useCallback, useMemo, useState } from 'react';
import { CheckCircle2, Compass, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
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
}

const SHEET_OPTIONS = [
  { id: 'all', label: 'Full Catalog' },
  ...FLAGSHIP_SHEETS.map((s) => ({ id: s.id, label: s.label })),
] as const;

export function SkillRoadmapView({ onOpenProblem, onOpenCourse }: SkillRoadmapViewProps) {
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  const verdictFor = useCatalogItemVerdict();
  const { lists } = useSyncedStudyLists();

  const [sheetFilter, setSheetFilter] = useState<string>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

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

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId],
  );

  const activeFocusId = hoveredNodeId ?? selectedNodeId;
  const related = useMemo(
    () => (activeFocusId ? relatedRoadmapNodeIds(activeFocusId, graph.nodes) : null),
    [activeFocusId, graph.nodes],
  );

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
      className="mx-auto w-full max-w-7xl space-y-4 px-4 py-5 sm:px-6"
    >
      <div className="flex flex-col gap-3 rounded-xl border border-edge bg-panel p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Interactive DSA Skill Tree
          </div>
          <h2 className="m-0 text-base font-semibold text-ink sm:text-lg">
            Follow prerequisite patterns from Arrays to Graphs, DP &amp; Design
          </h2>
          <p className="m-0 text-xs text-ink3">
            Hover any topic to trace prerequisites and unlocked paths. Click a node to open its
            ordered problem checklist.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[160px] space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-ink3">Roadmap mastery</span>
              <span className="font-mono font-semibold tabular-nums text-ink">
                {graph.solvedProblems}/{graph.totalProblems} ({pct}%)
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-panel2" aria-hidden="true">
              <div
                className="h-full rounded-full bg-accent transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {recommendedNode ? (
            <button
              type="button"
              onClick={() => setSelectedNodeId(recommendedNode.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition hover:opacity-90"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Next: {recommendedNode.label}
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Roadmap sheet filter"
        >
          {SHEET_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={sheetFilter === opt.id}
              onClick={() => {
                setSheetFilter(opt.id);
                setSelectedNodeId(null);
              }}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-xs font-medium transition',
                sheetFilter === opt.id
                  ? 'border-accent bg-accent/12 text-ink'
                  : 'border-edge bg-panel text-ink2 hover:border-accent/40 hover:text-ink',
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
                  setSelectedNodeId(null);
                }
              }}
              className="rounded-lg border border-edge bg-panel px-2.5 py-1.5 text-xs text-ink2 outline-none focus:border-accent"
            >
              <option value="">My Lists ({lists.length})…</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.title} ({list.itemIds.length})
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden items-center gap-3 pr-2 text-[11px] text-ink3 sm:flex">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Mastered
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-accent" /> Recommended / Active
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full border border-edge bg-panel2" /> To do
            </span>
          </div>
          <button
            type="button"
            aria-label="Zoom out roadmap"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
            className="rounded-lg border border-edge bg-panel p-1.5 text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-lg border border-edge bg-panel px-2 py-1 font-mono text-xs tabular-nums text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            aria-label="Zoom in roadmap"
            onClick={() => setZoom((z) => Math.min(1.2, Number((z + 0.1).toFixed(2))))}
            className="rounded-lg border border-edge bg-panel p-1.5 text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {graph.nodes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-edge bg-panel p-10 text-center text-sm text-ink3">
          No roadmap problems match this filter yet. Try switching to Full Catalog or Core 75.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-edge bg-panel/60 p-2">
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
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" className="fill-edge" />
                  </marker>
                  <marker
                    id="roadmap-arrow-accent"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--accent, #3b82f6)" />
                  </marker>
                </defs>
                {graph.edges.map((edge) => {
                  const isHighlighted =
                    Boolean(activeFocusId) &&
                    (edge.from === activeFocusId ||
                      edge.to === activeFocusId ||
                      (related?.ancestors.has(edge.from) &&
                        (related.ancestors.has(edge.to) || edge.to === activeFocusId)));
                  const isDimmed = Boolean(activeFocusId) && !isHighlighted;
                  return (
                    <path
                      key={edge.id}
                      d={edge.path}
                      fill="none"
                      stroke={isHighlighted ? 'var(--accent, #3b82f6)' : 'currentColor'}
                      strokeWidth={isHighlighted ? 2.5 : 1.5}
                      markerEnd={
                        isHighlighted ? 'url(#roadmap-arrow-accent)' : 'url(#roadmap-arrow-muted)'
                      }
                      className={cn(
                        'transition-all duration-150',
                        !isHighlighted && 'text-edge',
                        isDimmed && 'opacity-25',
                      )}
                    />
                  );
                })}
              </svg>

              {graph.nodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                const isRelated =
                  !activeFocusId ||
                  node.id === activeFocusId ||
                  related?.ancestors.has(node.id) ||
                  related?.descendants.has(node.id);
                const nodePct = node.total > 0 ? Math.round((node.solved / node.total) * 100) : 0;

                return (
                  <button
                    key={node.id}
                    type="button"
                    data-testid={`roadmap-node-${node.id}`}
                    aria-pressed={isSelected}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                    onFocus={() => setHoveredNodeId(node.id)}
                    onBlur={() => setHoveredNodeId((cur) => (cur === node.id ? null : cur))}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{ left: node.x, top: node.y, width: node.width, height: node.height }}
                    className={cn(
                      'group absolute flex flex-col justify-between overflow-hidden rounded-xl border bg-panel p-2.5 text-left shadow-sm transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                      isSelected
                        ? 'border-accent ring-2 ring-accent/30'
                        : node.status === 'mastered'
                          ? 'border-emerald-500/50 bg-emerald-500/5 hover:border-emerald-500'
                          : node.status === 'recommended'
                            ? 'border-accent/60 hover:border-accent'
                            : 'border-edge hover:border-accent/50 hover:shadow',
                      !isRelated && 'opacity-35',
                    )}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                        {node.label}
                      </span>
                      {node.status === 'mastered' ? (
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-500"
                          aria-label="Mastered"
                        />
                      ) : node.status === 'recommended' ? (
                        <span className="shrink-0 rounded bg-accent/15 px-1 py-0.5 font-mono text-[9px] font-semibold uppercase text-accent">
                          Next
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
                        {node.difficulty.Easy.total > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            E {node.difficulty.Easy.solved}/{node.difficulty.Easy.total}
                          </span>
                        ) : null}
                        {node.difficulty.Medium.total > 0 ? (
                          <span className="text-amber-600 dark:text-amber-400">
                            M {node.difficulty.Medium.solved}/{node.difficulty.Medium.total}
                          </span>
                        ) : null}
                        {node.difficulty.Hard.total > 0 ? (
                          <span className="text-rose-600 dark:text-rose-400">
                            H {node.difficulty.Hard.solved}/{node.difficulty.Hard.total}
                          </span>
                        ) : null}
                      </div>
                      <span className="font-mono text-[10px] font-semibold tabular-nums text-ink2">
                        {node.solved}/{node.total}
                      </span>
                    </div>

                    <div
                      className="h-1 w-full overflow-hidden rounded-full bg-panel2"
                      aria-hidden="true"
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          node.status === 'mastered' ? 'bg-emerald-500' : 'bg-accent',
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
          onClose={() => setSelectedNodeId(null)}
          onSelectNode={setSelectedNodeId}
          onOpenProblem={openFromNode}
          onStartTopic={startTopic}
          {...(onOpenCourse ? { onOpenCourse } : {})}
        />
      ) : null}
    </div>
  );
}
