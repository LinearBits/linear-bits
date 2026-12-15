/**
 * Whole-graph auto layout (dagre, or ELK for large graphs). Kept apart from the
 * hand-placed layouts in ./layoutAlgorithms: those sit on the path every panel
 * node loads through ./layout, and dagre only needs to load where a canvas
 * frame is built or organized.
 */
import { Position, type Edge } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { layoutEstimate } from '../tokens';
import type { LayoutDir } from './layoutAlgorithms';

type LayoutEngine = 'dagre' | 'elk';

const ELK_NODE_THRESHOLD = 20;

/** Pick layout engine from env or graph size (large graphs benefit from ELK layered). */
function resolveLayoutEngine(nodeCount: number): LayoutEngine {
  const pref = import.meta.env.VITE_LAYOUT_ENGINE;
  if (pref === 'elk') return 'elk';
  if (pref === 'dagre') return 'dagre';
  return nodeCount >= ELK_NODE_THRESHOLD ? 'elk' : 'dagre';
}

function elkDirection(rankdir: LayoutDir): string {
  return rankdir === 'LR' ? 'RIGHT' : 'DOWN';
}

function handlesForDir(rankdir: LayoutDir) {
  return rankdir === 'LR'
    ? { sourcePosition: Position.Right, targetPosition: Position.Left }
    : { sourcePosition: Position.Bottom, targetPosition: Position.Top };
}

/** Auto-organize the graph with dagre (loaded lazily to keep dagre off initial canvas boot). */
async function layoutGraphDagre(
  nodes: PanelFlowNode[],
  edges: Edge[],
  rankdir: LayoutDir = 'TB',
): Promise<PanelFlowNode[]> {
  if (nodes.length === 0) return nodes;
  const { default: dagre } = await import('@dagrejs/dagre');
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir, nodesep: 40, ranksep: 52, marginx: 24, marginy: 24 });
  g.setDefaultEdgeLabel(() => ({}));
  const dims = new Map<string, { w: number; h: number }>();
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!;
    const est = layoutEstimate(n.data.kind ?? n.id);
    const w = n.width ?? est.w;
    const h = n.height ?? est.estH;
    dims.set(n.id, { w, h });
    g.setNode(n.id, { width: w, height: h });
  }
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i]!;
    g.setEdge(e.source, e.target);
  }
  dagre.layout(g);
  return nodes.map((n) => {
    const p = g.node(n.id);
    if (!p) return n;
    const dim = dims.get(n.id);
    const w = dim ? dim.w : (n.width ?? 0);
    const h = dim ? dim.h : (n.height ?? 0);
    const nextX = p.x - w / 2;
    const nextY = p.y - h / 2;
    if (n.position.x === nextX && n.position.y === nextY) return n;
    return { ...n, position: { x: nextX, y: nextY } };
  });
}

let cachedElkInstance: { layout: (graph: any) => Promise<any> } | null = null;

/** ELK layered layout — better for dense graphs; async because elkjs returns a Promise. */
async function layoutGraphElk(
  nodes: PanelFlowNode[],
  edges: Edge[],
  rankdir: LayoutDir = 'TB',
): Promise<PanelFlowNode[]> {
  if (nodes.length === 0) return nodes;
  // Dynamic import keeps ~425 KiB gzip elkjs off the default canvas-open graph.
  if (!cachedElkInstance) {
    const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
    cachedElkInstance = new ELK();
  }
  const elk = cachedElkInstance;
  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': elkDirection(rankdir),
      'elk.spacing.nodeNode': '40',
      'elk.layered.spacing.nodeNodeBetweenLayers': '52',
    },
    children: nodes.map((n) => {
      const est = layoutEstimate(n.data.kind ?? n.id);
      return {
        id: n.id,
        width: n.width ?? est.w,
        height: n.height ?? est.estH,
      };
    }),
    edges: edges.map((e) => ({
      id: e.id,
      sources: [e.source],
      targets: [e.target],
    })),
  };
  const layouted = await elk.layout(graph);
  const positions = new Map<string, { x: number; y: number }>();
  for (const child of layouted.children ?? []) {
    if (child.id && child.x != null && child.y != null) {
      positions.set(child.id, { x: child.x, y: child.y });
    }
  }
  const handles = handlesForDir(rankdir);
  return nodes.map((n) => {
    const pos = positions.get(n.id);
    if (!pos) return n;
    return { ...n, ...handles, position: { x: pos.x, y: pos.y } };
  });
}

/** Resolve engine preference and run the matching layout (ELK when selected). */
export async function layoutGraphAsync(
  nodes: PanelFlowNode[],
  edges: Edge[],
  rankdir: LayoutDir = 'TB',
  engine?: LayoutEngine,
): Promise<PanelFlowNode[]> {
  const pick = engine ?? resolveLayoutEngine(nodes.length);
  if (pick === 'elk') {
    // The ELK chunk is a lazy import: offline or after a deploy swapped the
    // chunk hashes it rejects, and Tidy would silently do nothing. Fall back to
    // the smaller lazy dagre chunk.
    try {
      return await layoutGraphElk(nodes, edges, rankdir);
    } catch (error) {
      if (import.meta.env.DEV) console.warn('[canvas] ELK layout failed; using dagre', error);
    }
  }
  return await layoutGraphDagre(nodes, edges, rankdir);
}
