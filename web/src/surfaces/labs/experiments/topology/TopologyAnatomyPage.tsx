import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  FocusIcon,
  Layers3Icon,
  Link2Icon,
  MousePointer2Icon,
  RefreshCwIcon,
  RouteIcon,
  ScissorsIcon,
  SparklesIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useWindowMetrics } from '../useWindowMetrics';
import {
  PanelPuzzleChrome,
  type PuzzleJoint,
} from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import {
  TOPOLOGY_CHAPTERS,
  connectedComponentCount,
  getTopologyScene,
  topologicalLayers,
  type TopologyAccent,
  type TopologyChapter,
  type TopologyChapterId,
  type TopologyNodeSpec,
} from './topologyAnatomyData';
import '../experiments-chrome.css';
import './TopologyAnatomyPage.css';

const PIECE_WIDTH = 146;
const PIECE_HEIGHT = 76;
const SUBGRAPH_WIDTH = 220;
const SUBGRAPH_HEIGHT = 166;
const CHAPTER_GAP = 132;
const TRACED_SYSTEMS = ['system-ingest', 'system-reason', 'system-deliver'] as const;
const MINI_PIECE = 'M -6 -5 h 8 v 3 a 2.5 2.5 0 1 1 0 4 v 3 h -8 z';

type SurfaceMetrics = {
  width: number;
  height: number;
  compact: boolean;
};

type TopologyLinkData = Record<string, unknown> & {
  accent: TopologyAccent;
  active: boolean;
  muted: boolean;
  outer?: boolean;
};

type TopologyFlowEdge = Edge<TopologyLinkData, 'topology-link'>;

type TopologyPieceNodeData = Record<string, unknown> & {
  spec: TopologyNodeSpec;
  active: boolean;
  muted: boolean;
  compact: boolean;
  directed: boolean;
  incoming: number;
  outgoing: number;
  onSelect: (id: string) => void;
};

type TopologyPieceFlowNode = Node<TopologyPieceNodeData, 'topology-piece'>;

type TopologySubgraphNodeData = TopologyPieceNodeData & {
  traceIndex: number;
};

type TopologySubgraphFlowNode = Node<TopologySubgraphNodeData, 'topology-subgraph'>;
type TopologyInnerFlowNode = TopologyPieceFlowNode | TopologySubgraphFlowNode;

type TopologyChapterNodeData = Record<string, unknown> & {
  chapter: TopologyChapter;
  active: boolean;
  compact: boolean;
  first: boolean;
  last: boolean;
};

type TopologyChapterFlowNode = Node<TopologyChapterNodeData, 'topology-chapter'>;

function readSurfaceMetrics(): SurfaceMetrics {
  if (typeof window === 'undefined') return { width: 920, height: 520, compact: false };
  if (window.innerWidth < 640) {
    return {
      width: Math.max(304, window.innerWidth - 28),
      height: 690,
      compact: true,
    };
  }
  if (window.innerWidth < 960) {
    return {
      width: Math.max(600, window.innerWidth - 72),
      height: 570,
      compact: false,
    };
  }
  return { width: 920, height: 520, compact: false };
}

function jointLayout(
  compact: boolean,
  incoming: number,
  outgoing: number,
  width: number,
  height: number,
) {
  const joints: PuzzleJoint[] = [];
  if (incoming > 0) {
    joints.push({
      kind: 'socket',
      side: compact ? 'top' : 'left',
      offset: compact ? width / 2 : height / 2,
    });
  }
  if (outgoing > 0) {
    joints.push({
      kind: 'tab',
      side: compact ? 'bottom' : 'right',
      offset: compact ? width / 2 : height / 2,
    });
  }
  return joints;
}

function TopologyPieceNode({ data }: NodeProps<TopologyPieceFlowNode>) {
  const joints = jointLayout(data.compact, data.incoming, data.outgoing, PIECE_WIDTH, PIECE_HEIGHT);
  const targetPosition = data.compact ? Position.Top : Position.Left;
  const sourcePosition = data.compact ? Position.Bottom : Position.Right;
  return (
    <div
      className={cn(
        'topology-piece-node panel-node--puzzle',
        `is-${data.spec.accent}`,
        data.active && 'is-active',
        data.muted && 'is-muted',
      )}
      style={{ width: PIECE_WIDTH, height: PIECE_HEIGHT }}
    >
      <PanelPuzzleChrome width={PIECE_WIDTH} height={PIECE_HEIGHT} joints={joints} parted />
      {data.incoming > 0 ? (
        <Handle
          id={data.compact ? 'in-top' : 'in-left'}
          type="target"
          position={targetPosition}
          className="puzzle-anchor"
          style={data.compact ? { left: PIECE_WIDTH / 2 } : { top: PIECE_HEIGHT / 2 }}
        />
      ) : null}
      {data.outgoing > 0 ? (
        <Handle
          id={data.compact ? 'out-bottom' : 'out-right'}
          type="source"
          position={sourcePosition}
          className="puzzle-anchor"
          style={data.compact ? { left: PIECE_WIDTH / 2 } : { top: PIECE_HEIGHT / 2 }}
        />
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="topology-piece-node__button nodrag nowheel"
        aria-pressed={data.active}
        aria-label={`${data.spec.role} ${data.spec.label}: ${data.spec.teaching}`}
        onClick={() => data.onSelect(data.spec.id)}
      >
        <span className="topology-piece-node__role">{data.spec.role}</span>
        <span className="topology-piece-node__identity">
          <strong>{data.spec.label}</strong>
          <small>{data.spec.meta}</small>
        </span>
        <span className="topology-piece-node__degree">
          {data.directed ? (
            <>
              <span>in {data.incoming}</span>
              <span>out {data.outgoing}</span>
            </>
          ) : (
            <span>degree {data.incoming + data.outgoing}</span>
          )}
        </span>
      </button>
    </div>
  );
}

function TopologySubgraphNode({ data }: NodeProps<TopologySubgraphFlowNode>) {
  const joints = jointLayout(
    data.compact,
    data.incoming,
    data.outgoing,
    SUBGRAPH_WIDTH,
    SUBGRAPH_HEIGHT,
  );
  const targetPosition = data.compact ? Position.Top : Position.Left;
  const sourcePosition = data.compact ? Position.Bottom : Position.Right;
  return (
    <div
      className={cn(
        'topology-subgraph-node panel-node--puzzle',
        `is-${data.spec.accent}`,
        data.active && 'is-active',
        data.muted && 'is-muted',
      )}
      style={{ width: SUBGRAPH_WIDTH, height: SUBGRAPH_HEIGHT }}
    >
      <PanelPuzzleChrome width={SUBGRAPH_WIDTH} height={SUBGRAPH_HEIGHT} joints={joints} parted />
      {data.incoming > 0 ? (
        <Handle
          id={data.compact ? 'in-top' : 'in-left'}
          type="target"
          position={targetPosition}
          className="puzzle-anchor"
          style={data.compact ? { left: SUBGRAPH_WIDTH / 2 } : { top: SUBGRAPH_HEIGHT / 2 }}
        />
      ) : null}
      {data.outgoing > 0 ? (
        <Handle
          id={data.compact ? 'out-bottom' : 'out-right'}
          type="source"
          position={sourcePosition}
          className="puzzle-anchor"
          style={data.compact ? { left: SUBGRAPH_WIDTH / 2 } : { top: SUBGRAPH_HEIGHT / 2 }}
        />
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="topology-subgraph-node__button nodrag nowheel"
        aria-pressed={data.active}
        aria-label={`${data.spec.label}: ${data.spec.teaching}`}
        onClick={() => data.onSelect(data.spec.id)}
      >
        <span className="topology-subgraph-node__header">
          <span>
            <small>{data.spec.role}</small>
            <strong>{data.spec.label}</strong>
          </span>
          <span>{data.spec.members?.length ?? 0} nodes</span>
        </span>
        <span className="topology-subgraph-node__canvas" aria-hidden="true">
          {data.spec.members?.map((member, index) => (
            <span
              key={member}
              className={cn(
                'topology-subgraph-node__micro',
                data.active && index <= data.traceIndex && 'is-traced',
              )}
            >
              <i />
              {member}
            </span>
          ))}
        </span>
        <span className="topology-subgraph-node__meta">{data.spec.meta}</span>
      </button>
    </div>
  );
}

function TopologyJigsawEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  label,
  data,
}: EdgeProps<TopologyFlowEdge>) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    curvature: data?.outer ? 0.28 : 0.38,
  });
  return (
    <>
      <g
        className={cn(
          'topology-jigsaw-edge',
          data?.active && 'is-active',
          data?.muted && 'is-muted',
          data?.outer && 'is-outer',
        )}
        style={{
          ['--topology-edge-accent' as string]: `var(--topology-${data?.accent ?? 'violet'})`,
        }}
      >
        <path d={path} className="topology-jigsaw-edge__glow" />
        <path d={path} className="topology-jigsaw-edge__line" markerEnd={markerEnd} />
        <path d={MINI_PIECE} className="topology-jigsaw-edge__piece">
          <animateMotion
            dur={data?.outer ? '3.8s' : '2.7s'}
            repeatCount="indefinite"
            rotate="auto"
            path={path}
          />
        </path>
      </g>
      {label ? (
        <EdgeLabelRenderer>
          <span
            className={cn(
              'topology-jigsaw-edge__label nodrag nopan',
              data?.active && 'is-active',
              data?.muted && 'is-muted',
              data?.outer && 'is-outer',
            )}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)` }}
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

function buildInnerFlow(
  chapter: TopologyChapter,
  compact: boolean,
  selectedId: string | null,
  cycleEnabled: boolean,
  bridgeEnabled: boolean,
  onSelect: (id: string) => void,
): { nodes: TopologyInnerFlowNode[]; edges: TopologyFlowEdge[] } {
  const scene = getTopologyScene(chapter.id, { cycleEnabled, bridgeEnabled });
  const degree = new Map(scene.nodes.map((node) => [node.id, { incoming: 0, outgoing: 0 }]));
  const directedNodes = new Set<string>();
  for (const edge of scene.edges) {
    if (edge.directed) {
      directedNodes.add(edge.source);
      directedNodes.add(edge.target);
    }
    const source = degree.get(edge.source);
    const target = degree.get(edge.target);
    if (source) source.outgoing += 1;
    if (target) target.incoming += 1;
  }
  const connected = new Set<string>();
  if (selectedId) {
    connected.add(selectedId);
    for (const edge of scene.edges) {
      if (edge.source === selectedId || edge.target === selectedId) {
        connected.add(edge.source);
        connected.add(edge.target);
      }
    }
  }
  const traceIndex = TRACED_SYSTEMS.indexOf(selectedId as (typeof TRACED_SYSTEMS)[number]);
  const nodes: TopologyInnerFlowNode[] = scene.nodes.map((spec) => {
    const nodeDegree = degree.get(spec.id) ?? { incoming: 0, outgoing: 0 };
    const displaySpec =
      cycleEnabled && spec.id === 'structure-f'
        ? {
            ...spec,
            meta: 'back-edge source',
            teaching:
              'F now points back to C. That one outgoing edge closes a cycle and blocks every topological order.',
            role: 'cycle vertex',
          }
        : spec;
    const base = {
      id: spec.id,
      position: compact ? spec.compactPosition : spec.position,
      draggable: false,
      selectable: false,
      focusable: false,
      ariaLabel: `${spec.role} ${spec.label}`,
    };
    const shared = {
      spec: displaySpec,
      active: selectedId === spec.id,
      muted: selectedId !== null && !connected.has(spec.id),
      compact,
      directed: directedNodes.has(spec.id),
      incoming: nodeDegree.incoming,
      outgoing: nodeDegree.outgoing,
      onSelect,
    };
    if (spec.members) {
      return {
        ...base,
        type: 'topology-subgraph' as const,
        data: { ...shared, traceIndex },
      };
    }
    return {
      ...base,
      type: 'topology-piece' as const,
      data: shared,
    };
  });
  const edges: TopologyFlowEdge[] = scene.edges.map((spec) => {
    const active = selectedId === spec.source || selectedId === spec.target;
    return {
      id: spec.id,
      type: 'topology-link',
      source: spec.source,
      target: spec.target,
      sourceHandle: compact ? 'out-bottom' : 'out-right',
      targetHandle: compact ? 'in-top' : 'in-left',
      label: spec.label,
      selectable: false,
      animated: false,
      data: {
        accent: spec.accent,
        active,
        muted: selectedId !== null && !active,
      },
      ...(spec.directed
        ? {
            markerEnd: {
              type: MarkerType.ArrowClosed,
              width: 13,
              height: 13,
              color: 'var(--ink3)',
            },
          }
        : {}),
    };
  });
  return { nodes, edges };
}

const INNER_NODE_TYPES = {
  'topology-piece': TopologyPieceNode,
  'topology-subgraph': TopologySubgraphNode,
};

const TOPOLOGY_EDGE_TYPES = { 'topology-link': TopologyJigsawEdge };

function MiniTopologyCanvasInner({
  chapter,
  compact,
  selectedId,
  cycleEnabled,
  bridgeEnabled,
  onSelect,
}: {
  chapter: TopologyChapter;
  compact: boolean;
  selectedId: string | null;
  cycleEnabled: boolean;
  bridgeEnabled: boolean;
  onSelect: (id: string) => void;
}) {
  const flow = useMemo(
    () => buildInnerFlow(chapter, compact, selectedId, cycleEnabled, bridgeEnabled, onSelect),
    [bridgeEnabled, chapter, compact, cycleEnabled, onSelect, selectedId],
  );
  return (
    <ReactFlow<TopologyInnerFlowNode, TopologyFlowEdge>
      nodes={flow.nodes}
      edges={flow.edges}
      nodeTypes={INNER_NODE_TYPES}
      edgeTypes={TOPOLOGY_EDGE_TYPES}
      nodesDraggable={false}
      nodesConnectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      elementsSelectable={false}
      zoomOnScroll={false}
      zoomOnPinch={false}
      zoomOnDoubleClick={false}
      panOnDrag={false}
      preventScrolling={false}
      fitView
      fitViewOptions={{ padding: compact ? 0.08 : 0.13, minZoom: 0.38, maxZoom: 1.08 }}
      proOptions={{ hideAttribution: true }}
      aria-label={`${chapter.title} nested topology canvas`}
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1.05} />
    </ReactFlow>
  );
}

function MiniTopologyCanvas(props: Parameters<typeof MiniTopologyCanvasInner>[0]) {
  return (
    <ReactFlowProvider key={`${props.chapter.id}-${props.compact ? 'compact' : 'wide'}`}>
      <MiniTopologyCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

function sceneStatus(
  chapter: TopologyChapter,
  cycleEnabled: boolean,
  bridgeEnabled: boolean,
): string {
  const scene = getTopologyScene(chapter.id, { cycleEnabled, bridgeEnabled });
  if (chapter.id === 'primitives') return 'A → B';
  if (chapter.id === 'neighborhoods') return 'in 2 · out 2';
  if (chapter.id === 'structures') {
    const layers = topologicalLayers(
      scene.nodes.map((node) => node.id),
      scene.edges,
    );
    return layers ? `${layers.length} topological layers` : 'cycle detected · order blocked';
  }
  if (chapter.id === 'components') {
    const count = connectedComponentCount(
      scene.nodes.map((node) => node.id),
      scene.edges,
    );
    return `${count} connected component${count === 1 ? '' : 's'}`;
  }
  return '3 canvases · 2 interfaces';
}

function TopologyChapterNode({ data }: NodeProps<TopologyChapterFlowNode>) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const [bridgeEnabled, setBridgeEnabled] = useState(true);
  const selected = data.chapter.nodes.find((node) => node.id === selectedId);
  const selectNode = useCallback((id: string) => {
    setSelectedId((current) => (current === id ? null : id));
  }, []);
  const status = sceneStatus(data.chapter, cycleEnabled, bridgeEnabled);
  const insight =
    data.chapter.id === 'structures' && cycleEnabled
      ? 'The new F → C back-edge closes a loop. No vertex inside that loop can reach in-degree zero, so topological ordering stops.'
      : data.chapter.id === 'components' && !bridgeEnabled
        ? 'With C — D removed, no route crosses between the two regions. The graph now has two connected components.'
        : (selected?.teaching ?? data.chapter.takeaway);
  const traceSystem = () => {
    const index = TRACED_SYSTEMS.indexOf(selectedId as (typeof TRACED_SYSTEMS)[number]);
    setSelectedId(index < TRACED_SYSTEMS.length - 1 ? (TRACED_SYSTEMS[index + 1] ?? null) : null);
  };

  return (
    <article
      className={cn(
        'topology-chapter-node',
        `is-${data.chapter.accent}`,
        data.active && 'is-current',
      )}
      data-chapter={data.chapter.id}
      data-testid={`topology-chapter-${data.chapter.id}`}
    >
      {!data.first ? <span className="topology-chapter-node__socket" aria-hidden="true" /> : null}
      {!data.last ? <span className="topology-chapter-node__tab" aria-hidden="true" /> : null}
      {!data.first ? (
        <Handle id="chapter-in" type="target" position={Position.Top} className="puzzle-anchor" />
      ) : null}
      {!data.last ? (
        <Handle
          id="chapter-out"
          type="source"
          position={Position.Bottom}
          className="puzzle-anchor"
        />
      ) : null}

      <header className="topology-chapter-node__header">
        <span className="topology-chapter-node__index">{data.chapter.index}</span>
        <span className="topology-chapter-node__heading">
          <small>{data.chapter.eyebrow}</small>
          <strong>{data.chapter.title}</strong>
        </span>
        <span className="topology-chapter-node__metrics">
          {data.chapter.metrics.map((metric) => (
            <span key={metric}>{metric}</span>
          ))}
        </span>
      </header>

      <div className="topology-chapter-node__canvas nodrag nowheel nopan">
        <MiniTopologyCanvas
          chapter={data.chapter}
          compact={data.compact}
          selectedId={selectedId}
          cycleEnabled={cycleEnabled}
          bridgeEnabled={bridgeEnabled}
          onSelect={selectNode}
        />
        <span
          className={cn(
            'topology-chapter-node__status',
            data.chapter.id === 'structures' && cycleEnabled && 'is-danger',
          )}
          aria-live="polite"
        >
          <span /> {status}
        </span>
        <div className="topology-chapter-node__actions">
          {data.chapter.id === 'structures' ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setCycleEnabled((current) => !current);
                setSelectedId(cycleEnabled ? null : 'structure-f');
              }}
            >
              {cycleEnabled ? <RefreshCwIcon size={12} /> : <Link2Icon size={12} />}
              {cycleEnabled ? 'Repair the DAG' : 'Add a back-edge'}
            </button>
          ) : null}
          {data.chapter.id === 'components' ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setBridgeEnabled((current) => !current);
                setSelectedId(bridgeEnabled ? 'component-c' : null);
              }}
            >
              {bridgeEnabled ? <ScissorsIcon size={12} /> : <Link2Icon size={12} />}
              {bridgeEnabled ? 'Cut the bridge' : 'Join the regions'}
            </button>
          ) : null}
          {data.chapter.id === 'systems' ? (
            <button tabIndex={0} type="button" onClick={traceSystem}>
              <RouteIcon size={12} />
              {selectedId === 'system-deliver' ? 'Reset trace' : 'Trace the system'}
            </button>
          ) : null}
          {selectedId ? (
            <button tabIndex={0} type="button" onClick={() => setSelectedId(null)}>
              <MousePointer2Icon size={12} /> Clear focus
            </button>
          ) : null}
        </div>
      </div>

      <footer className="topology-chapter-node__footer">
        <div className="topology-chapter-node__description">
          <p>{data.chapter.description}</p>
          <div aria-label={`${data.chapter.title} vocabulary`}>
            {data.chapter.terms.map((term) => (
              <span key={term}>{term}</span>
            ))}
          </div>
        </div>
        <aside className="topology-chapter-node__insight" aria-live="polite">
          <span>
            <SparklesIcon size={12} /> Look here
          </span>
          <p>{insight}</p>
        </aside>
      </footer>
    </article>
  );
}

const ATLAS_NODE_TYPES = { 'topology-chapter': TopologyChapterNode };

function atlasNodes(
  surface: SurfaceMetrics,
  activeChapter: TopologyChapterId,
): TopologyChapterFlowNode[] {
  return TOPOLOGY_CHAPTERS.map((chapter, index) => ({
    id: `topology-chapter:${chapter.id}`,
    type: 'topology-chapter',
    position: { x: 0, y: index * (surface.height + CHAPTER_GAP) },
    width: surface.width,
    height: surface.height,
    style: { width: surface.width, height: surface.height },
    draggable: false,
    connectable: false,
    selectable: true,
    focusable: false,
    data: {
      chapter,
      active: activeChapter === chapter.id,
      compact: surface.compact,
      first: index === 0,
      last: index === TOPOLOGY_CHAPTERS.length - 1,
    },
  }));
}

function atlasEdges(): TopologyFlowEdge[] {
  return TOPOLOGY_CHAPTERS.slice(0, -1).map((chapter, index) => {
    const next = TOPOLOGY_CHAPTERS[index + 1];
    return {
      id: `topology-chapter-link:${chapter.id}`,
      type: 'topology-link',
      source: `topology-chapter:${chapter.id}`,
      target: `topology-chapter:${next?.id ?? chapter.id}`,
      sourceHandle: 'chapter-out',
      targetHandle: 'chapter-in',
      label: `${chapter.title} → ${next?.eyebrow ?? ''}`,
      selectable: false,
      data: {
        accent: next?.accent ?? chapter.accent,
        active: false,
        muted: false,
        outer: true,
      },
    };
  });
}

function TopologyAtlasFlow({ onBack }: TopologyAnatomyPageProps) {
  const surface = useWindowMetrics(readSurfaceMetrics);
  const [activeChapter, setActiveChapter] = useState<TopologyChapterId>('primitives');
  const { fitView } = useReactFlow<TopologyChapterFlowNode, TopologyFlowEdge>();
  const nodes = useMemo(() => atlasNodes(surface, activeChapter), [activeChapter, surface]);
  const edges = useMemo(atlasEdges, []);

  const focusChapter = useCallback(
    (id: TopologyChapterId, duration = 420) => {
      setActiveChapter(id);
      void fitView({
        nodes: [{ id: `topology-chapter:${id}` }],
        padding: surface.compact ? 0.06 : 0.14,
        minZoom: 0.34,
        maxZoom: 1,
        duration,
      });
    },
    [fitView, surface.compact],
  );

  // Re-frame on mount and resize only. Keyed on `activeChapter` too, every
  // chapter change re-ran this a frame later with duration 0 and cut off the
  // animated pan `focusChapter` had just started.
  const activeChapterRef = useRef(activeChapter);
  activeChapterRef.current = activeChapter;
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => focusChapter(activeChapterRef.current, 0));
    return () => window.cancelAnimationFrame(frame);
  }, [focusChapter, surface.height, surface.width]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest('button')) return;
    const index = TOPOLOGY_CHAPTERS.findIndex((chapter) => chapter.id === activeChapter);
    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      const next = TOPOLOGY_CHAPTERS[Math.min(TOPOLOGY_CHAPTERS.length - 1, index + 1)];
      if (next) focusChapter(next.id);
      event.preventDefault();
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      const previous = TOPOLOGY_CHAPTERS[Math.max(0, index - 1)];
      if (previous) focusChapter(previous.id);
      event.preventDefault();
    } else if (event.key.toLowerCase() === 'f') {
      focusChapter(activeChapter);
      event.preventDefault();
    } else if (event.key === 'Escape') {
      onBack();
    }
  };

  return (
    <div
      className="topology-anatomy-page"
      data-testid="topology-anatomy-page"
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <ReactFlow<TopologyChapterFlowNode, TopologyFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={ATLAS_NODE_TYPES}
        edgeTypes={TOPOLOGY_EDGE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        minZoom={0.22}
        maxZoom={1.14}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => focusChapter(node.data.chapter.id)}
        aria-label="Graph topology anatomy — canvas of nested canvases"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.1} />
        <Panel position="top-left" className="nodrag topology-anatomy-page__chrome">
          <ExperimentsChromeStrip
            onBack={onBack}
            backLabel="Back to experiment projects"
            meta="Experiment Project · 04"
            title="Graph Topology Anatomy"
            spine={TOPOLOGY_CHAPTERS.map((chapter) => ({
              id: chapter.id,
              label: chapter.eyebrow,
              active: chapter.id === activeChapter,
              onClick: () => focusChapter(chapter.id),
            }))}
            trailing={
              <span>
                <Layers3Icon size={11} /> 5 nested canvases
              </span>
            }
          />
        </Panel>
        <Panel position="bottom-center" className="nodrag">
          <span className="experiments-chrome-caption topology-anatomy-page__caption">
            <FocusIcon size={12} /> Select a node for its anatomy · use ↑ ↓ to move between canvases
          </span>
        </Panel>
        <MiniMap
          position="bottom-left"
          pannable
          zoomable
          nodeColor="var(--panel2)"
          maskColor="color-mix(in srgb, var(--bg) 64%, transparent)"
        />
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

type TopologyAnatomyPageProps = {
  onBack: () => void;
};

export function TopologyAnatomyPage(props: TopologyAnatomyPageProps) {
  return (
    <ReactFlowProvider>
      <TopologyAtlasFlow {...props} />
    </ReactFlowProvider>
  );
}
