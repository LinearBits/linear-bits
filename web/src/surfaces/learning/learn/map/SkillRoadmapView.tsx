import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MarkerType, Panel, type Edge } from '@xyflow/react';
import { CheckCircle2Icon, CircleDotIcon } from 'lucide-react';
import { CourseCanvasGraph, type CourseFlowNode } from './CourseCanvas';
import { useLiveCatalog } from '@/content/catalogStore';
import { getBrowseItemsForCategory } from '@/content/browse';
import { FLAGSHIP_SHEETS, flagshipSheetById } from '@/content/flagshipSheets';
import type { Item } from '@/content/types';
import { useLiveTaxonomy } from '@/content/taxonomyLive';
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
  companions?: readonly CourseFlowNode[];
  /** Label for the focused subset toggle, e.g. "Data Structures". */
  focusLabel?: string;
  /** Optional topic ID requested externally (e.g. jumping from Pattern Flowchart). */
  initialSelectedNodeId?: string | null;
  /** Called when the externally requested selection has been consumed or cleared. */
  onSelectedNodeChange?: (nodeId: string | null) => void;
}

const ROADMAP_IDS = new Set(ROADMAP_NODE_SPECS.map((spec) => spec.id));

const SHEET_OPTIONS = [
  { id: 'all', label: 'Full catalog' },
  ...FLAGSHIP_SHEETS.map((s) => ({ id: s.id, label: s.label })),
] as const;

export function SkillRoadmapView({
  onOpenProblem,
  onOpenCourse,
  embedded = false,
  focusNodeIds = null,
  companions,
  focusLabel,
  initialSelectedNodeId = null,
  onSelectedNodeChange,
}: SkillRoadmapViewProps) {
  const catalog = useLiveCatalog();
  const { categories } = useLiveTaxonomy();
  const learningStateFor = useLearningStateResolver();
  const verdictFor = useCatalogItemVerdict();
  const { lists } = useSyncedStudyLists();

  const [sheetFilter, setSheetFilter] = useState<string>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(initialSelectedNodeId);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [highlightFocusOnly, setHighlightFocusOnly] = useState(true);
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
    for (const { id } of categories) {
      if (!ROADMAP_IDS.has(id)) continue;
      const problems = getBrowseItemsForCategory(id, catalog).filter(
        (item) => item.kind === 'problem',
      );
      map.set(id, problems);
      for (const item of problems) {
        const st = learningStateFor(item);
        if (st.completed || st.mastered) solved.add(item.id);
        else if (st.attempted || st.status === 'in-progress') attempted.add(item.id);
      }
    }
    return { itemsByCategory: map, solvedIds: solved, attemptedIds: attempted };
  }, [catalog, categories, learningStateFor]);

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

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph.nodes, selectedNodeId],
  );

  const selectedSyllabus =
    selectedNode &&
    (catalog.getCourse(selectedNode.id)?.id ??
      selectedNode.items.find((item) => catalog.getCourse(item.courseId))?.courseId);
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

  const skillNodes = useMemo<CourseFlowNode[]>(
    () =>
      graph.nodes.map((node) => {
        const dimmed = Boolean(
          (trackScoped && !focusNodeIds?.has(node.id)) ||
          (activeFocusId &&
            activeFocusId !== node.id &&
            !related?.ancestors.has(node.id) &&
            !related?.descendants.has(node.id)),
        );
        return {
          id: node.id,
          type: 'courseNode',
          position: { x: node.x, y: node.y },
          style: { width: node.width },
          data: {
            ariaLabel: `${node.label}, ${node.solved} of ${node.total} problems solved`,
            testId: `roadmap-node-${node.id}`,
            variant: 'topic',
            tone:
              node.status === 'mastered' ? 'good' : node.status === 'todo' ? 'neutral' : 'accent',
            active: node.id === selectedNodeId,
            dimmed,
            onActivate: () => selectNode(node.id),
            onHover: (hovered) =>
              setHoveredNodeId((current) =>
                hovered ? node.id : current === node.id ? null : current,
              ),
            label: (
              <span className="grid w-full gap-2">
                <span className="flex items-start justify-between gap-1.5 text-xs font-semibold leading-tight text-ink">
                  {node.label}
                  {node.status === 'mastered' ? (
                    <CheckCircle2Icon
                      size={14}
                      className="shrink-0 text-good"
                      aria-label="Mastered"
                    />
                  ) : node.status === 'recommended' ? (
                    <span className="rounded bg-accentbg px-1 text-[12px] uppercase text-accent">
                      Next
                    </span>
                  ) : node.status === 'in-progress' ? (
                    <CircleDotIcon
                      size={14}
                      className="shrink-0 text-accent"
                      aria-label="In progress"
                    />
                  ) : null}
                </span>
                <span className="flex items-center justify-between gap-1 font-mono text-[12px] tabular-nums text-ink3">
                  <span className="flex gap-1.5">
                    {(['Easy', 'Medium', 'Hard'] as const)
                      .filter((d) => node.difficulty[d].total)
                      .map((d) => (
                        <span key={d} title={d}>
                          {d[0]} {node.difficulty[d].solved}/{node.difficulty[d].total}
                        </span>
                      ))}
                  </span>
                  <strong className="text-ink2">
                    {node.solved}/{node.total}
                  </strong>
                </span>
                <span
                  className="h-1 overflow-hidden rounded-full bg-surface-200"
                  aria-hidden="true"
                >
                  <span
                    className={cn(
                      'block h-full',
                      node.status === 'mastered' ? 'bg-good' : 'bg-accent',
                    )}
                    style={{ width: `${(100 * node.solved) / node.total}%` }}
                  />
                </span>
              </span>
            ),
          },
        };
      }),
    [graph.nodes, trackScoped, focusNodeIds, activeFocusId, related, selectedNodeId, selectNode],
  );

  const nodes = useMemo(() => {
    if (!companions?.length || sheetFilter !== 'all') return skillNodes;
    const columnWidth =
      Math.max(...companions.map((node) => Number(node.style?.width ?? 240))) + 28;
    const columns = Math.min(
      3,
      Math.max(1, Math.floor((graph.width + 28) / columnWidth)),
      companions.length,
    );
    const startX = (graph.width - (columns * columnWidth - 28)) / 2;
    return [
      ...skillNodes,
      ...companions.map((node, i) => ({
        ...node,
        position: {
          x: startX + (i % columns) * columnWidth,
          y: graph.height + 38 + Math.floor(i / columns) * 150,
        },
      })),
    ];
  }, [companions, graph.height, graph.width, sheetFilter, skillNodes]);

  const edges = useMemo<Edge[]>(
    () =>
      graph.edges.map((edge) => {
        const highlighted = Boolean(
          activeFocusId &&
          (edge.to === activeFocusId ||
            edge.from === activeFocusId ||
            (related?.ancestors.has(edge.from) && related.ancestors.has(edge.to))),
        );
        const dimmed =
          (activeFocusId && !highlighted) ||
          (trackScoped && (!focusNodeIds?.has(edge.from) || !focusNodeIds.has(edge.to)));
        const stroke = highlighted ? 'var(--accent)' : 'var(--border-stronger)';
        return {
          id: edge.id,
          source: edge.from,
          target: edge.to,
          style: { stroke, opacity: dimmed ? 0.2 : 1, strokeWidth: highlighted ? 2.5 : 1.5 },
          markerEnd: { type: MarkerType.ArrowClosed, color: stroke },
        };
      }),
    [graph.edges, activeFocusId, related, trackScoped, focusNodeIds],
  );

  const firstNode = graph.nodes.find((node) => !trackScoped || focusNodeIds?.has(node.id));
  return (
    <>
      <CourseCanvasGraph
        nodes={nodes}
        edges={edges}
        viewKey={`roadmap:${focusLabel ?? 'all'}:${sheetFilter}:${trackScoped}`}
        {...(firstNode ? { focusId: firstNode.id } : {})}
      />
      <Panel
        position="top-left"
        className="course-canvas__map-tools"
        data-testid="skill-roadmap-view"
      >
        {!embedded ? <h2 className="text-sm font-semibold text-ink">DSA Skill Map</h2> : null}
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

        {nodes.length === 0 ? (
          <p role="status" className="m-0 p-2 text-xs text-ink2">
            No topics match this study list.
          </p>
        ) : null}
      </Panel>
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
          {...(onOpenCourse && selectedSyllabus
            ? { onOpenCourse: () => onOpenCourse(selectedSyllabus) }
            : {})}
        />
      ) : null}
    </>
  );
}
