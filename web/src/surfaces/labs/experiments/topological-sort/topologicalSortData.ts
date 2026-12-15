export type SortNodeId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
export type SortTieBreak = 'alphabetical' | 'reverse';
type SortStatus = 'ready' | 'running' | 'complete' | 'cycle';
type SortAccent = 'blue' | 'violet' | 'mint' | 'amber';

export type TopologicalSortNode = {
  id: SortNodeId;
  label: string;
  detail: string;
  accent: SortAccent;
  position: { x: number; y: number };
};

export type TopologicalSortEdge = {
  id: string;
  source: SortNodeId;
  target: SortNodeId;
  conditional?: 'cycle';
};

type IndegreeUpdate = {
  edgeId: string;
  nodeId: SortNodeId;
  before: number;
  after: number;
  unlocked: boolean;
};

export type KahnStep = {
  index: number;
  status: SortStatus;
  selected: SortNodeId | null;
  queueBefore: readonly SortNodeId[];
  queueAfter: readonly SortNodeId[];
  output: readonly SortNodeId[];
  indegree: Readonly<Record<SortNodeId, number>>;
  updates: readonly IndegreeUpdate[];
  removedEdgeIds: readonly string[];
  blockedIds: readonly SortNodeId[];
  cyclePath: readonly SortNodeId[] | null;
};

export const SORT_NODES: readonly TopologicalSortNode[] = [
  {
    id: 'A',
    label: 'Brief',
    detail: 'Define the product',
    accent: 'blue',
    position: { x: 22, y: 34 },
  },
  {
    id: 'B',
    label: 'Research',
    detail: 'Gather evidence',
    accent: 'violet',
    position: { x: 22, y: 224 },
  },
  {
    id: 'C',
    label: 'Interface',
    detail: 'Map the experience',
    accent: 'mint',
    position: { x: 202, y: 12 },
  },
  {
    id: 'D',
    label: 'Data model',
    detail: 'Shape the records',
    accent: 'amber',
    position: { x: 202, y: 132 },
  },
  {
    id: 'E',
    label: 'API contract',
    detail: 'Name the boundaries',
    accent: 'blue',
    position: { x: 202, y: 252 },
  },
  {
    id: 'F',
    label: 'Frontend',
    detail: 'Build the interface',
    accent: 'violet',
    position: { x: 402, y: 52 },
  },
  {
    id: 'G',
    label: 'Service',
    detail: 'Build the engine',
    accent: 'mint',
    position: { x: 402, y: 222 },
  },
  {
    id: 'H',
    label: 'Release',
    detail: 'Ship the system',
    accent: 'amber',
    position: { x: 582, y: 132 },
  },
];

export const SORT_EDGES: readonly TopologicalSortEdge[] = [
  { id: 'A-C', source: 'A', target: 'C' },
  { id: 'A-D', source: 'A', target: 'D' },
  { id: 'B-D', source: 'B', target: 'D' },
  { id: 'B-E', source: 'B', target: 'E' },
  { id: 'C-F', source: 'C', target: 'F' },
  { id: 'D-F', source: 'D', target: 'F' },
  { id: 'D-G', source: 'D', target: 'G' },
  { id: 'E-G', source: 'E', target: 'G' },
  { id: 'F-H', source: 'F', target: 'H' },
  { id: 'G-H', source: 'G', target: 'H' },
];

const CYCLE_EDGE: TopologicalSortEdge = {
  id: 'H-A',
  source: 'H',
  target: 'A',
  conditional: 'cycle',
};

function compareIds(a: SortNodeId, b: SortNodeId, tieBreak: SortTieBreak) {
  const value = a.localeCompare(b);
  return tieBreak === 'alphabetical' ? value : -value;
}

function sortIds(ids: readonly SortNodeId[], tieBreak: SortTieBreak) {
  return [...ids].sort((a, b) => compareIds(a, b, tieBreak));
}

function validateGraph(
  nodes: readonly TopologicalSortNode[],
  edges: readonly TopologicalSortEdge[],
) {
  const nodeIds = new Set<SortNodeId>();
  for (const node of nodes) {
    if (nodeIds.has(node.id)) throw new Error(`Duplicate node id: ${node.id}`);
    nodeIds.add(node.id);
  }
  const edgeIds = new Set<string>();
  for (const edge of edges) {
    if (edgeIds.has(edge.id)) throw new Error(`Duplicate edge id: ${edge.id}`);
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      throw new Error(`Unknown endpoint on edge: ${edge.id}`);
    }
    edgeIds.add(edge.id);
  }
}

export function getSortEdges(cycleEnabled: boolean): readonly TopologicalSortEdge[] {
  return cycleEnabled ? [...SORT_EDGES, CYCLE_EDGE] : SORT_EDGES;
}

export function getInitialIndegree(
  nodes: readonly TopologicalSortNode[],
  edges: readonly TopologicalSortEdge[],
): Record<SortNodeId, number> {
  const indegree = Object.fromEntries(nodes.map((node) => [node.id, 0])) as Record<
    SortNodeId,
    number
  >;
  for (const edge of edges) indegree[edge.target] += 1;
  return indegree;
}

function findDirectedCycle(
  nodeIds: readonly SortNodeId[],
  edges: readonly TopologicalSortEdge[],
): readonly SortNodeId[] | null {
  const allowed = new Set(nodeIds);
  const adjacency = new Map<SortNodeId, SortNodeId[]>();
  for (const id of nodeIds) adjacency.set(id, []);
  for (const edge of edges) {
    if (allowed.has(edge.source) && allowed.has(edge.target)) {
      adjacency.get(edge.source)?.push(edge.target);
    }
  }
  for (const targets of adjacency.values()) targets.sort((a, b) => a.localeCompare(b));

  const visiting = new Set<SortNodeId>();
  const visited = new Set<SortNodeId>();
  const path: SortNodeId[] = [];

  const visit = (id: SortNodeId): SortNodeId[] | null => {
    visiting.add(id);
    path.push(id);
    for (const target of adjacency.get(id) ?? []) {
      if (visiting.has(target)) {
        const start = path.indexOf(target);
        return [...path.slice(start), target];
      }
      if (!visited.has(target)) {
        const cycle = visit(target);
        if (cycle) return cycle;
      }
    }
    path.pop();
    visiting.delete(id);
    visited.add(id);
    return null;
  };

  for (const id of [...nodeIds].sort((a, b) => a.localeCompare(b))) {
    if (visited.has(id)) continue;
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return null;
}

export function buildKahnTimeline(
  nodes: readonly TopologicalSortNode[],
  edges: readonly TopologicalSortEdge[],
  tieBreak: SortTieBreak = 'alphabetical',
): readonly KahnStep[] {
  validateGraph(nodes, edges);
  const indegree = getInitialIndegree(nodes, edges);
  const outgoing = new Map<SortNodeId, TopologicalSortEdge[]>();
  for (const node of nodes) outgoing.set(node.id, []);
  for (const edge of edges) outgoing.get(edge.source)?.push(edge);
  for (const list of outgoing.values()) {
    list.sort((a, b) => a.target.localeCompare(b.target) || a.id.localeCompare(b.id));
  }

  let queue = sortIds(
    nodes.filter((node) => indegree[node.id] === 0).map((node) => node.id),
    tieBreak,
  );
  const output: SortNodeId[] = [];
  const removed = new Set<string>();
  const steps: KahnStep[] = [
    {
      index: 0,
      status: 'ready',
      selected: null,
      queueBefore: [],
      queueAfter: queue,
      output: [],
      indegree: { ...indegree },
      updates: [],
      removedEdgeIds: [],
      blockedIds: [],
      cyclePath: null,
    },
  ];

  while (queue.length > 0) {
    const queueBefore = [...queue];
    const selected = queue[0];
    if (!selected) break;
    queue = queue.slice(1);
    output.push(selected);
    const updates: IndegreeUpdate[] = [];

    for (const edge of outgoing.get(selected) ?? []) {
      const before = indegree[edge.target];
      const after = before - 1;
      indegree[edge.target] = after;
      removed.add(edge.id);
      const unlocked = after === 0;
      if (unlocked) queue.push(edge.target);
      updates.push({ edgeId: edge.id, nodeId: edge.target, before, after, unlocked });
    }

    queue = sortIds(queue, tieBreak);
    steps.push({
      index: steps.length,
      status: output.length === nodes.length ? 'complete' : 'running',
      selected,
      queueBefore,
      queueAfter: queue,
      output: [...output],
      indegree: { ...indegree },
      updates,
      removedEdgeIds: [...removed],
      blockedIds: [],
      cyclePath: null,
    });
  }

  if (output.length < nodes.length) {
    const emitted = new Set(output);
    const blockedIds = nodes
      .map((node) => node.id)
      .filter((id) => !emitted.has(id))
      .sort((a, b) => a.localeCompare(b));
    const cyclePath = findDirectedCycle(blockedIds, edges);
    const last = steps[steps.length - 1];
    if (last) {
      steps[steps.length - 1] = { ...last, status: 'cycle', blockedIds, cyclePath };
    }
  }

  return steps;
}

export function isValidTopologicalOrder(
  nodes: readonly TopologicalSortNode[],
  edges: readonly TopologicalSortEdge[],
  order: readonly SortNodeId[],
): boolean {
  if (order.length !== nodes.length || new Set(order).size !== nodes.length) return false;
  const position = new Map(order.map((id, index) => [id, index]));
  if (nodes.some((node) => !position.has(node.id))) return false;
  return edges.every(
    (edge) =>
      (position.get(edge.source) ?? Number.POSITIVE_INFINITY) < (position.get(edge.target) ?? -1),
  );
}
