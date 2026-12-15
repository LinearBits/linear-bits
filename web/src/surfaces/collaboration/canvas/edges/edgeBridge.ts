import { getConnectedEdges, getIncomers, getOutgoers, type Edge, type Node } from '@xyflow/react';

/**
 * The wires that keep a flow intact when `nodeId` is removed from the middle
 * of it: every panel feeding it gets wired to every panel it fed, through the
 * same ports the old wires used. Self-loops and pairs that are already wired
 * are skipped, so removing a node twice never doubles a connection.
 */
export function bridgeEdgesFor(
  nodeId: string,
  nodes: readonly Node[],
  edges: readonly Edge[],
): Edge[] {
  const node = nodes.find((n) => n.id === nodeId);
  if (!node) return [];
  const all = edges as Edge[];
  const incomers = getIncomers(node, nodes as Node[], all);
  const outgoers = getOutgoers(node, nodes as Node[], all);
  if (!incomers.length || !outgoers.length) return [];
  const connected = new Set(getConnectedEdges([node], all).map((e) => e.id));
  const wired = new Set(
    edges.filter((e) => !connected.has(e.id)).map((e) => `${e.source}\u0000${e.target}`),
  );
  const ids = new Set(edges.map((e) => e.id));
  const inEdgeBySource = new Map<string, Edge>();
  const outEdgeByTarget = new Map<string, Edge>();
  for (const e of edges) {
    if (e.target === nodeId && !inEdgeBySource.has(e.source)) inEdgeBySource.set(e.source, e);
    if (e.source === nodeId && !outEdgeByTarget.has(e.target)) outEdgeByTarget.set(e.target, e);
  }
  const bridges: Edge[] = [];
  for (const src of incomers) {
    const inEdge = inEdgeBySource.get(src.id);
    for (const tgt of outgoers) {
      if (src.id === tgt.id) continue;
      const pair = `${src.id}\u0000${tgt.id}`;
      if (wired.has(pair)) continue;
      wired.add(pair);
      const outEdge = outEdgeByTarget.get(tgt.id);
      let id = `e-${src.id}-${tgt.id}`;
      for (let n = 2; ids.has(id); n++) id = `e-${src.id}-${tgt.id}-${n}`;
      ids.add(id);
      bridges.push({
        id,
        source: src.id,
        target: tgt.id,
        ...(inEdge?.sourceHandle ? { sourceHandle: inEdge.sourceHandle } : {}),
        ...(outEdge?.targetHandle ? { targetHandle: outEdge.targetHandle } : {}),
        type: 'removable',
      });
    }
  }
  return bridges;
}

/** Whether removing `nodeId` would leave a gap worth bridging. */
export function canBridgeNode(nodeId: string, edges: readonly Edge[]): boolean {
  let into = false;
  let out = false;
  for (const e of edges) {
    if (e.target === nodeId && e.source !== nodeId) into = true;
    if (e.source === nodeId && e.target !== nodeId) out = true;
    if (into && out) return true;
  }
  return false;
}
