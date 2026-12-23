import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { cn } from '@/lib/utils/cn';
import {
  PanelPuzzleChrome,
  type PuzzleJoint,
} from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import {
  connectedComponentCount,
  getTopologyScene,
  topologicalLayers,
  type TopologyAccent,
  type TopologyChapter,
  type TopologyNodeSpec,
} from './topologyAnatomyData';

const PIECE_WIDTH = 146;
const PIECE_HEIGHT = 76;
const SUBGRAPH_WIDTH = 220;
const SUBGRAPH_HEIGHT = 166;
export const TRACED_SYSTEMS = ['system-ingest', 'system-reason', 'system-deliver'] as const;
const MINI_PIECE = 'M -6 -5 h 8 v 3 a 2.5 2.5 0 1 1 0 4 v 3 h -8 z';

export type TopologyLinkData = Record<string, unknown> & {
  accent: TopologyAccent;
  active: boolean;
  muted: boolean;
  outer?: boolean;
};

export type TopologyFlowEdge = Edge<TopologyLinkData, 'topology-link'>;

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

export const TOPOLOGY_EDGE_TYPES = { 'topology-link': TopologyJigsawEdge };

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

export function MiniTopologyCanvas(props: Parameters<typeof MiniTopologyCanvasInner>[0]) {
  return (
    <ReactFlowProvider key={`${props.chapter.id}-${props.compact ? 'compact' : 'wide'}`}>
      <MiniTopologyCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

export function sceneStatus(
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
