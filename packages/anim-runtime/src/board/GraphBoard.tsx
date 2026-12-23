import { useId, type CSSProperties } from 'react';
import {
  computeGraphEdges,
  computeGraphViewport,
  createGraphBoardIds,
  type GraphEdgeTone,
  type NodeBadgeData,
  type NodeBadgeProp,
  type NodeBadgeTone,
} from './graphBoardGeometry';
import {
  GraphBoardDefs,
  GraphEdgeLabelLayer,
  GraphEdgeLayer,
  GraphNodeLayer,
} from './GraphBoardLayers';

export type { NodeBadgeTone, NodeBadgeData, NodeBadgeProp };

export interface GraphBoardProps {
  adj: number[][];
  pos: [number, number][];
  nodeClass: (n: number) => string;
  label?: (n: number) => string | number;
  /** Contextual dynamic badge rendered on the node (e.g. dist, in-degree, low-link, clone copy). */
  nodeBadge?: (n: number) => NodeBadgeProp;
  /** Secondary subtitle beneath the node. */
  nodeSubtitle?: (n: number) => string | null | undefined;
  activeNode?: number | null;
  inspectNode?: number | null;
  highlightEdge?: [number, number] | null;
  /** Extra edges lit at once (e.g. a finished shortest path). */
  highlightEdges?: [number, number][];
  edgeTone?: GraphEdgeTone;
  /**
   * One edge drawn in the clash colour on its own, beside lit edges in their
   * own tone — e.g. an edge rejected for closing a cycle next to the tree so far.
   */
  clashEdge?: [number, number] | null;
  /** Optional weight/label drawn at each edge midpoint. */
  edgeLabel?: (v: number, u: number) => string | number | undefined;
  /** Draw directed edges (arrowheads, no reverse-dedup). Default false. */
  directed?: boolean;
  /** Enable curved Bezier arcs for bidirectional pairs or general curved edges. Default true. */
  curved?: boolean;
  width?: number;
  height?: number;
  nodeRadius?: number;
  pickedNode?: number | null;
  onNodeClick?: (node: number) => void;
  style?: CSSProperties;
  className?: string;
}

export function GraphBoard({
  adj,
  pos,
  nodeClass,
  label,
  nodeBadge,
  nodeSubtitle,
  activeNode = null,
  inspectNode = null,
  highlightEdge = null,
  highlightEdges = [],
  edgeTone = 'active',
  clashEdge = null,
  edgeLabel,
  directed = false,
  curved = true,
  width = 300,
  height = 220,
  nodeRadius = 20,
  pickedNode = null,
  onNodeClick,
  style,
  className = '',
}: GraphBoardProps) {
  const ids = createGraphBoardIds(useId());
  const { edges, hasCurvedEdges, hasAnyBadge } = computeGraphEdges({
    adj,
    pos,
    directed,
    curved,
    nodeRadius,
    highlightEdge,
    highlightEdges,
    edgeTone,
    clashEdge,
    edgeLabel,
    nodeBadge,
    ids,
  });

  const ringTone = edgeTone === 'clash' ? 'var(--edge-clash, #f43f5e)' : 'var(--accent, #6366f1)';
  const box = computeGraphViewport(pos, width, height, nodeRadius, hasAnyBadge, hasCurvedEdges);

  return (
    <svg
      viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
      width={box.w}
      height={box.h}
      role={onNodeClick ? 'group' : 'img'}
      aria-label="graph board"
      style={style}
      className={`graph-board-canvas ${className}`}
    >
      <GraphBoardDefs ids={ids} nodeRadius={nodeRadius} />
      <GraphEdgeLayer edges={edges} edgeGlowId={ids.edgeGlowId} />
      <GraphEdgeLabelLayer edges={edges} />
      <GraphNodeLayer
        pos={pos}
        nodeClass={nodeClass}
        label={label}
        nodeBadge={nodeBadge}
        nodeSubtitle={nodeSubtitle}
        activeNode={activeNode}
        inspectNode={inspectNode}
        pickedNode={pickedNode}
        nodeRadius={nodeRadius}
        ringTone={ringTone}
        haloAnimName={ids.haloAnimName}
        nodeHaloGlowId={ids.nodeHaloGlowId}
        onNodeClick={onNodeClick}
      />
    </svg>
  );
}
