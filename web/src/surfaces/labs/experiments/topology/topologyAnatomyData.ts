export type TopologyChapterId =
  | 'primitives'
  | 'neighborhoods'
  | 'structures'
  | 'components'
  | 'systems';

export type TopologyAccent = 'blue' | 'violet' | 'mint' | 'amber' | 'pink';

type TopologyPoint = { x: number; y: number };

export type TopologyNodeSpec = {
  id: string;
  label: string;
  meta: string;
  teaching: string;
  accent: TopologyAccent;
  role: string;
  position: TopologyPoint;
  compactPosition: TopologyPoint;
  members?: readonly string[];
};

export type TopologyEdgeSpec = {
  id: string;
  source: string;
  target: string;
  label: string;
  accent: TopologyAccent;
  directed: boolean;
  conditional?: 'cycle' | 'bridge';
};

export type TopologyChapter = {
  id: TopologyChapterId;
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  takeaway: string;
  accent: TopologyAccent;
  metrics: readonly string[];
  terms: readonly string[];
  nodes: readonly TopologyNodeSpec[];
  edges: readonly TopologyEdgeSpec[];
};

export type TopologySceneOptions = {
  cycleEnabled?: boolean;
  bridgeEnabled?: boolean;
};

export const TOPOLOGY_CHAPTERS: readonly TopologyChapter[] = [
  {
    id: 'primitives',
    index: '01',
    eyebrow: 'Primitive kit',
    title: 'An edge is a fitted relationship',
    description:
      'Every graph starts with vertices and the links between them. The tab marks the source port, the socket marks the target port, and the arrow tells you which way the relationship travels.',
    takeaway: 'Read the link as a sentence: vertex A points to vertex B.',
    accent: 'blue',
    metrics: ['2 vertices', '1 directed edge', '4 visible parts'],
    terms: ['vertex body', 'identity', 'state', 'source tab', 'target socket', 'direction'],
    nodes: [
      {
        id: 'primitive-a',
        label: 'A',
        meta: 'ready',
        teaching:
          'A vertex combines a stable identity with state. Its outgoing tab exposes a relationship that another vertex can accept.',
        accent: 'blue',
        role: 'source vertex',
        position: { x: 96, y: 86 },
        compactPosition: { x: 66, y: 30 },
      },
      {
        id: 'primitive-b',
        label: 'B',
        meta: 'waiting on A',
        teaching:
          'The socket on B is the target handle. The arrow enters this side, so B receives the relationship from A.',
        accent: 'violet',
        role: 'target vertex',
        position: { x: 566, y: 86 },
        compactPosition: { x: 66, y: 190 },
      },
    ],
    edges: [
      {
        id: 'primitive-a-b',
        source: 'primitive-a',
        target: 'primitive-b',
        label: 'directed edge · A → B',
        accent: 'blue',
        directed: true,
      },
    ],
  },
  {
    id: 'neighborhoods',
    index: '02',
    eyebrow: 'Neighborhood',
    title: 'Degree describes the local topology',
    description:
      'A node’s neighborhood is the set of vertices one hop away. Incoming sockets count in-degree; outgoing tabs count out-degree; together they reveal how the node participates locally.',
    takeaway: 'The center has in-degree 2 and out-degree 2.',
    accent: 'violet',
    metrics: ['5 vertices', '4 links', 'degree(A) = 4'],
    terms: ['neighbor', 'adjacency', 'in-degree', 'out-degree', 'one-hop view'],
    nodes: [
      {
        id: 'neighbor-b',
        label: 'B',
        meta: 'incoming',
        teaching: 'B is an in-neighbor because its edge points into A.',
        accent: 'blue',
        role: 'in-neighbor',
        position: { x: 28, y: 16 },
        compactPosition: { x: 10, y: 8 },
      },
      {
        id: 'neighbor-c',
        label: 'C',
        meta: 'incoming',
        teaching: 'C contributes the second incoming relationship, raising A’s in-degree to two.',
        accent: 'blue',
        role: 'in-neighbor',
        position: { x: 28, y: 174 },
        compactPosition: { x: 164, y: 8 },
      },
      {
        id: 'neighbor-a',
        label: 'A',
        meta: 'in 2 · out 2',
        teaching:
          'A is the focal vertex. Two arrows enter its socket and two leave its tab, so total degree is four.',
        accent: 'violet',
        role: 'focal vertex',
        position: { x: 344, y: 94 },
        compactPosition: { x: 87, y: 124 },
      },
      {
        id: 'neighbor-d',
        label: 'D',
        meta: 'outgoing',
        teaching: 'D is an out-neighbor because A points toward it.',
        accent: 'mint',
        role: 'out-neighbor',
        position: { x: 660, y: 16 },
        compactPosition: { x: 10, y: 240 },
      },
      {
        id: 'neighbor-e',
        label: 'E',
        meta: 'outgoing',
        teaching: 'E receives A’s second outgoing relationship.',
        accent: 'mint',
        role: 'out-neighbor',
        position: { x: 660, y: 174 },
        compactPosition: { x: 164, y: 240 },
      },
    ],
    edges: [
      {
        id: 'neighbor-b-a',
        source: 'neighbor-b',
        target: 'neighbor-a',
        label: 'incoming',
        accent: 'blue',
        directed: true,
      },
      {
        id: 'neighbor-c-a',
        source: 'neighbor-c',
        target: 'neighbor-a',
        label: 'incoming',
        accent: 'blue',
        directed: true,
      },
      {
        id: 'neighbor-a-d',
        source: 'neighbor-a',
        target: 'neighbor-d',
        label: 'outgoing',
        accent: 'mint',
        directed: true,
      },
      {
        id: 'neighbor-a-e',
        source: 'neighbor-a',
        target: 'neighbor-e',
        label: 'outgoing',
        accent: 'mint',
        directed: true,
      },
    ],
  },
  {
    id: 'structures',
    index: '03',
    eyebrow: 'Structure emerges',
    title: 'Paths compose into a DAG — until one link loops back',
    description:
      'Branches split work, merges join dependencies, and paths chain them together. With every edge moving forward the graph is acyclic, so its vertices can be arranged in topological layers.',
    takeaway: 'A cycle removes every valid topological order.',
    accent: 'mint',
    metrics: ['6 vertices', '6 forward links', '5 layers'],
    terms: ['path', 'branch', 'merge', 'DAG', 'cycle', 'topological layer'],
    nodes: [
      {
        id: 'structure-a',
        label: 'A',
        meta: 'source · L0',
        teaching: 'A has no prerequisites, so it starts in topological layer zero.',
        accent: 'blue',
        role: 'source',
        position: { x: 4, y: 104 },
        compactPosition: { x: 84, y: 0 },
      },
      {
        id: 'structure-b',
        label: 'B',
        meta: 'branch · L1',
        teaching: 'B and C can trade places because neither depends on the other.',
        accent: 'violet',
        role: 'branch',
        position: { x: 170, y: 28 },
        compactPosition: { x: 4, y: 96 },
      },
      {
        id: 'structure-c',
        label: 'C',
        meta: 'branch · L1',
        teaching: 'C shares layer one with B. Both become ready as soon as A is removed.',
        accent: 'violet',
        role: 'branch',
        position: { x: 170, y: 180 },
        compactPosition: { x: 164, y: 96 },
      },
      {
        id: 'structure-d',
        label: 'D',
        meta: 'merge · L2',
        teaching: 'D is a merge: it stays locked until both B and C are complete.',
        accent: 'mint',
        role: 'merge',
        position: { x: 340, y: 104 },
        compactPosition: { x: 84, y: 192 },
      },
      {
        id: 'structure-e',
        label: 'E',
        meta: 'path · L3',
        teaching: 'E extends the path after the merge and occupies the next topological layer.',
        accent: 'amber',
        role: 'path vertex',
        position: { x: 510, y: 104 },
        compactPosition: { x: 84, y: 288 },
      },
      {
        id: 'structure-f',
        label: 'F',
        meta: 'sink · L4',
        teaching: 'F has no outgoing edge in the DAG, so it is the final sink.',
        accent: 'pink',
        role: 'sink',
        position: { x: 680, y: 104 },
        compactPosition: { x: 84, y: 384 },
      },
    ],
    edges: [
      {
        id: 'structure-a-b',
        source: 'structure-a',
        target: 'structure-b',
        label: 'branch',
        accent: 'blue',
        directed: true,
      },
      {
        id: 'structure-a-c',
        source: 'structure-a',
        target: 'structure-c',
        label: 'branch',
        accent: 'blue',
        directed: true,
      },
      {
        id: 'structure-b-d',
        source: 'structure-b',
        target: 'structure-d',
        label: 'prerequisite',
        accent: 'violet',
        directed: true,
      },
      {
        id: 'structure-c-d',
        source: 'structure-c',
        target: 'structure-d',
        label: 'prerequisite',
        accent: 'violet',
        directed: true,
      },
      {
        id: 'structure-d-e',
        source: 'structure-d',
        target: 'structure-e',
        label: 'path',
        accent: 'mint',
        directed: true,
      },
      {
        id: 'structure-e-f',
        source: 'structure-e',
        target: 'structure-f',
        label: 'path',
        accent: 'amber',
        directed: true,
      },
      {
        id: 'structure-f-c',
        source: 'structure-f',
        target: 'structure-c',
        label: 'back-edge · cycle',
        accent: 'pink',
        directed: true,
        conditional: 'cycle',
      },
    ],
  },
  {
    id: 'components',
    index: '04',
    eyebrow: 'Connected components',
    title: 'A single bridge can hold two regions together',
    description:
      'A connected component is a maximal group whose vertices can reach one another. The highlighted bridge joins two dense regions; cut it and one system becomes two components.',
    takeaway: 'Bridge edges and articulation vertices are structural single points of failure.',
    accent: 'amber',
    metrics: ['6 vertices', '2 dense regions', '1 bridge'],
    terms: ['component', 'bridge edge', 'articulation point', 'reachability', 'cut'],
    nodes: [
      {
        id: 'component-a',
        label: 'A',
        meta: 'region α',
        teaching: 'A belongs to the left connected region.',
        accent: 'blue',
        role: 'component α',
        position: { x: 18, y: 26 },
        compactPosition: { x: 4, y: 4 },
      },
      {
        id: 'component-b',
        label: 'B',
        meta: 'region α',
        teaching: 'B has alternate routes inside the left cluster.',
        accent: 'blue',
        role: 'component α',
        position: { x: 188, y: 26 },
        compactPosition: { x: 164, y: 4 },
      },
      {
        id: 'component-c',
        label: 'C',
        meta: 'articulation',
        teaching: 'C is the articulation vertex touching the only bridge to the right region.',
        accent: 'amber',
        role: 'articulation vertex',
        position: { x: 104, y: 176 },
        compactPosition: { x: 84, y: 104 },
      },
      {
        id: 'component-d',
        label: 'D',
        meta: 'bridge endpoint',
        teaching: 'D is the receiving endpoint of the bridge and the gateway into region beta.',
        accent: 'amber',
        role: 'bridge endpoint',
        position: { x: 506, y: 176 },
        compactPosition: { x: 84, y: 246 },
      },
      {
        id: 'component-e',
        label: 'E',
        meta: 'region β',
        teaching: 'E belongs to the right connected region.',
        accent: 'pink',
        role: 'component β',
        position: { x: 422, y: 26 },
        compactPosition: { x: 4, y: 346 },
      },
      {
        id: 'component-f',
        label: 'F',
        meta: 'region β',
        teaching: 'F remains reachable from D and E even after the bridge is cut.',
        accent: 'pink',
        role: 'component β',
        position: { x: 592, y: 26 },
        compactPosition: { x: 164, y: 346 },
      },
    ],
    edges: [
      {
        id: 'component-a-b',
        source: 'component-a',
        target: 'component-b',
        label: 'local link',
        accent: 'blue',
        directed: false,
      },
      {
        id: 'component-b-c',
        source: 'component-b',
        target: 'component-c',
        label: 'local link',
        accent: 'blue',
        directed: false,
      },
      {
        id: 'component-c-a',
        source: 'component-c',
        target: 'component-a',
        label: 'local link',
        accent: 'blue',
        directed: false,
      },
      {
        id: 'component-d-e',
        source: 'component-d',
        target: 'component-e',
        label: 'local link',
        accent: 'pink',
        directed: false,
      },
      {
        id: 'component-e-f',
        source: 'component-e',
        target: 'component-f',
        label: 'local link',
        accent: 'pink',
        directed: false,
      },
      {
        id: 'component-f-d',
        source: 'component-f',
        target: 'component-d',
        label: 'local link',
        accent: 'pink',
        directed: false,
      },
      {
        id: 'component-c-d',
        source: 'component-c',
        target: 'component-d',
        label: 'bridge',
        accent: 'amber',
        directed: false,
        conditional: 'bridge',
      },
    ],
  },
  {
    id: 'systems',
    index: '05',
    eyebrow: 'Graph of subgraphs',
    title: 'A canvas can become a node in a larger topology',
    description:
      'Real systems hide local complexity behind stable interfaces. Each large node below is its own component canvas; jigsaw ports connect those canvases into one inspectable end-to-end topology.',
    takeaway: 'Zoom out and a subgraph becomes one composable node.',
    accent: 'pink',
    metrics: ['3 component canvases', '9 inner nodes', '2 interfaces'],
    terms: ['subgraph', 'boundary', 'interface port', 'composition', 'system topology'],
    nodes: [
      {
        id: 'system-ingest',
        label: 'Ingest canvas',
        meta: 'event boundary',
        teaching:
          'The ingest subgraph owns capture, parsing, and validation behind one output port.',
        accent: 'blue',
        role: 'component canvas',
        position: { x: 8, y: 54 },
        compactPosition: { x: 40, y: 0 },
        members: ['Capture', 'Parse', 'Validate'],
      },
      {
        id: 'system-reason',
        label: 'Reason canvas',
        meta: 'decision boundary',
        teaching:
          'The reasoning subgraph accepts events, ranks possibilities, and emits one decision.',
        accent: 'violet',
        role: 'component canvas',
        position: { x: 294, y: 54 },
        compactPosition: { x: 40, y: 188 },
        members: ['Model', 'Rank', 'Decide'],
      },
      {
        id: 'system-deliver',
        label: 'Deliver canvas',
        meta: 'experience boundary',
        teaching:
          'The delivery subgraph turns a decision into queued work, an API response, and visible UI.',
        accent: 'pink',
        role: 'component canvas',
        position: { x: 580, y: 54 },
        compactPosition: { x: 40, y: 376 },
        members: ['Queue', 'API', 'Interface'],
      },
    ],
    edges: [
      {
        id: 'system-ingest-reason',
        source: 'system-ingest',
        target: 'system-reason',
        label: 'validated events',
        accent: 'blue',
        directed: true,
      },
      {
        id: 'system-reason-deliver',
        source: 'system-reason',
        target: 'system-deliver',
        label: 'decisions',
        accent: 'pink',
        directed: true,
      },
    ],
  },
];

function getTopologyChapter(id: TopologyChapterId): TopologyChapter {
  const chapter = TOPOLOGY_CHAPTERS.find((candidate) => candidate.id === id);
  if (!chapter) throw new Error(`Unknown topology chapter: ${id}`);
  return chapter;
}

export function getTopologyScene(
  id: TopologyChapterId,
  options: TopologySceneOptions = {},
): Pick<TopologyChapter, 'nodes' | 'edges'> {
  const chapter = getTopologyChapter(id);
  return {
    nodes: chapter.nodes,
    edges: chapter.edges.filter((edge) => {
      if (edge.conditional === 'cycle') return options.cycleEnabled === true;
      if (edge.conditional === 'bridge') return options.bridgeEnabled !== false;
      return true;
    }),
  };
}

export function topologicalLayers(
  nodeIds: readonly string[],
  edges: readonly Pick<TopologyEdgeSpec, 'source' | 'target' | 'directed'>[],
): string[][] | null {
  const indegree = new Map(nodeIds.map((id) => [id, 0]));
  const outgoing = new Map(nodeIds.map((id) => [id, [] as string[]]));
  for (const edge of edges) {
    if (!edge.directed || !indegree.has(edge.source) || !indegree.has(edge.target)) continue;
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
    outgoing.get(edge.source)?.push(edge.target);
  }

  let frontier = nodeIds.filter((id) => indegree.get(id) === 0);
  const layers: string[][] = [];
  let visited = 0;
  while (frontier.length > 0) {
    const layer = [...frontier];
    layers.push(layer);
    visited += layer.length;
    const next: string[] = [];
    for (const source of layer) {
      for (const target of outgoing.get(source) ?? []) {
        const remaining = (indegree.get(target) ?? 0) - 1;
        indegree.set(target, remaining);
        if (remaining === 0) next.push(target);
      }
    }
    frontier = next;
  }
  return visited === nodeIds.length ? layers : null;
}

export function connectedComponentCount(
  nodeIds: readonly string[],
  edges: readonly Pick<TopologyEdgeSpec, 'source' | 'target'>[],
): number {
  const adjacency = new Map(nodeIds.map((id) => [id, [] as string[]]));
  for (const edge of edges) {
    adjacency.get(edge.source)?.push(edge.target);
    adjacency.get(edge.target)?.push(edge.source);
  }
  const visited = new Set<string>();
  let count = 0;
  for (const start of nodeIds) {
    if (visited.has(start)) continue;
    count += 1;
    const stack = [start];
    while (stack.length > 0) {
      const current = stack.pop();
      if (!current || visited.has(current)) continue;
      visited.add(current);
      for (const neighbor of adjacency.get(current) ?? []) {
        if (!visited.has(neighbor)) stack.push(neighbor);
      }
    }
  }
  return count;
}
