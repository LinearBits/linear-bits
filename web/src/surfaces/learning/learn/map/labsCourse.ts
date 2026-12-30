import { countLabel } from '@/lib/utils/plural';
import type { AtlasLabDef } from './courseGraph';
import type { MiniFlowSpec } from './nodes/MiniFlowPreview';
import {
  DATA_STRUCTURE_MEMORY_HUB_SPECS,
  type DataStructureMemoryHubCourseId,
  type DataStructureMemoryHubId,
} from '@/content/dataStructureMemoryHubSpecs';

const DATA_STRUCTURE_MEMORY_HUB_ICONS: Record<DataStructureMemoryHubCourseId, string> = {
  strings: 'Type',
  'hash-maps': 'Hash',
  'linked-lists': 'Link',
  'stacks-queues': 'Layers',
  trees: 'ListTree',
  tries: 'GitBranch',
  heaps: 'Triangle',
  matrices: 'Grid',
  database: 'Database',
  graphs: 'Network',
  design: 'Boxes',
};

/**
 * The Labs territory: experiment projects for local development only
 * (experiments hub + atlas when `isExperimentsEnabled()`). Ids match
 * ExperimentsPage sections — never ship these as customer destinations.
 */
export const LABS = [
  {
    id: 'tokenizers',
    title: 'Tokenizer Laboratory',
    subtitle: 'Shape raw text into a live token stream with inspectable processors.',
    icon: 'FlaskConical',
    meta: '18 processors',
  },
  {
    id: 'algorithms',
    title: 'Algorithm Motion Lab',
    subtitle: 'Step-driven models for heaps, shortest paths, and dynamic programming.',
    icon: 'Code2',
    meta: '5 motion studies',
  },
  {
    id: 'sql-sandbox',
    title: 'SQL Analytics Sandbox',
    subtitle: 'Query columnar tables and window functions locally with DuckDB-Wasm.',
    icon: 'Database',
    meta: 'DuckDB-Wasm worker',
  },
  {
    id: 'design',
    title: 'Design Problem Atlas',
    subtitle: 'Thirty compact design studies with dual motion lanes and visual models.',
    icon: 'Boxes',
    meta: '30 systems',
  },
  {
    id: 'topology',
    title: 'Graph Topology Anatomy',
    subtitle: 'Open a canvas of nested canvases and see how graph structures snap together.',
    icon: 'Waypoints',
    meta: '5 nested canvases',
  },
  {
    id: 'topological-sort',
    title: 'Topological Sort Studio',
    subtitle:
      'Run Kahn’s algorithm across a DAG, its in-degree ledger, ready queue, and certified order.',
    icon: 'ListOrdered',
    meta: '4 linked canvases',
  },
  {
    id: 'memorize-array',
    title: 'Memorize Array',
    subtitle:
      'Build durable array recall through memory palaces, active recall, and solution reconstruction.',
    icon: 'Grid',
    meta: '8 recall canvases · 29 problems',
  },
  {
    id: 'memory-hub',
    title: 'Memory Hub',
    subtitle:
      'Work through arrays and ten algorithm families with recall recipes, visual stories, and personal cards.',
    icon: 'Library',
    meta: '12 live memory canvases',
  },
  ...DATA_STRUCTURE_MEMORY_HUB_SPECS.map((spec) => ({
    id: spec.id,
    title: spec.title,
    subtitle: spec.description,
    icon: DATA_STRUCTURE_MEMORY_HUB_ICONS[spec.courseId],
    meta: `${spec.families.length} memory ${
      spec.families.length === 1 ? 'district' : 'districts'
    } · ${countLabel(spec.cardCount, 'card', 'cards')}`,
  })),
  {
    id: 'memorize-dp',
    title: 'Memorize DP',
    subtitle:
      'Build durable dynamic-programming recall through state, transition, table order, and visual anchors.',
    icon: 'Database',
    meta: '7 memory districts · 16 patterns',
  },
  {
    id: 'dp-mind-map',
    title: 'DP Mind Map',
    subtitle:
      'Route every dynamic-programming problem by state shape, then connect the Learn deck to advanced families.',
    icon: 'Workflow',
    meta: '7 routes · 16 Learn · 23 beyond',
  },
  {
    id: 'chess-puzzle',
    title: 'Chess Tactics',
    subtitle:
      'An original, interactive study deck for learning forcing moves, mating nets, forks, and promotion finishes.',
    icon: 'Crown',
    meta: '5 original studies · offline progress',
  },
  {
    id: 'pattern-previews',
    title: 'Pattern Previews',
    subtitle:
      'Ten landing-art SVG studies for the “Learn the patterns” slot — open each canvas and pick one.',
    icon: 'Shapes',
    meta: '10 landing art studies',
  },
] as const satisfies readonly AtlasLabDef[];

const DATA_STRUCTURE_MEMORY_HUB_PREVIEWS = Object.fromEntries(
  DATA_STRUCTURE_MEMORY_HUB_SPECS.map((spec) => [
    spec.id,
    {
      nodes: [
        {
          id: 'cue',
          label: `${spec.shortTitle} cue`,
          meta: countLabel(spec.cardCount, 'pattern', 'patterns'),
          accent: 'blue',
          x: 0,
          y: 22,
        },
        {
          id: 'rule',
          label: 'Invariant',
          meta: `${spec.families.length} ${spec.families.length === 1 ? 'district' : 'districts'}`,
          accent: 'mint',
          x: 177,
          y: 78,
        },
        {
          id: 'moves',
          label: 'Three moves',
          meta: 'rebuild it',
          accent: 'violet',
          x: 355,
          y: 22,
        },
      ],
      edges: [
        ['cue', 'rule'],
        ['rule', 'moves'],
      ],
    } satisfies MiniFlowSpec,
  ]),
) as Record<DataStructureMemoryHubId, MiniFlowSpec>;

/** Stateless preview flows shown inside lab cards. */
export const LAB_PREVIEWS: Record<(typeof LABS)[number]['id'], MiniFlowSpec> = {
  tokenizers: {
    nodes: [
      { id: 'source', label: 'Text source', meta: '4 samples', accent: 'blue', x: 0, y: 70 },
      {
        id: 'processor',
        label: 'Tokenizer',
        meta: '18 processors',
        accent: 'violet',
        x: 175,
        y: 8,
      },
      { id: 'tokens', label: 'Token stream', meta: 'live output', accent: 'mint', x: 350, y: 70 },
    ],
    edges: [
      ['source', 'processor'],
      ['processor', 'tokens'],
    ],
  },
  algorithms: {
    nodes: [
      { id: 'heap', label: 'Heap', meta: 'tree motion', accent: 'amber', x: 0, y: 15 },
      { id: 'path', label: 'Shortest path', meta: 'route pulse', accent: 'violet', x: 177, y: 78 },
      { id: 'dynamic', label: 'Dynamic', meta: 'table fill', accent: 'pink', x: 355, y: 15 },
    ],
    edges: [
      ['heap', 'path'],
      ['path', 'dynamic'],
    ],
  },
  design: {
    nodes: [
      { id: 'signal', label: 'Signal flow', meta: '30 studies', accent: 'blue', x: 0, y: 18 },
      { id: 'state', label: 'State motion', meta: 'live models', accent: 'mint', x: 177, y: 78 },
      { id: 'model', label: 'Illustration', meta: 'visual atlas', accent: 'pink', x: 355, y: 18 },
    ],
    edges: [
      ['signal', 'state'],
      ['state', 'model'],
    ],
  },
  topology: {
    nodes: [
      { id: 'vertex', label: 'Vertex', meta: 'identity + state', accent: 'blue', x: 0, y: 22 },
      {
        id: 'component',
        label: 'Component',
        meta: 'nested canvas',
        accent: 'violet',
        x: 177,
        y: 78,
      },
      { id: 'system', label: 'System', meta: 'jigsaw topology', accent: 'mint', x: 355, y: 22 },
    ],
    edges: [
      ['vertex', 'component'],
      ['component', 'system'],
    ],
  },
  'topological-sort': {
    nodes: [
      { id: 'dag', label: 'DAG', meta: 'dependencies', accent: 'blue', x: 0, y: 22 },
      { id: 'ready', label: 'Ready queue', meta: 'in-degree 0', accent: 'mint', x: 177, y: 78 },
      { id: 'order', label: 'A → … → H', meta: 'valid order', accent: 'violet', x: 355, y: 22 },
    ],
    edges: [
      ['dag', 'ready'],
      ['ready', 'order'],
    ],
  },
  'memorize-array': {
    nodes: [
      { id: 'recognize', label: 'Recognize', meta: '29 cues', accent: 'blue', x: 0, y: 22 },
      { id: 'connect', label: 'Connect', meta: '8 districts', accent: 'pink', x: 177, y: 78 },
      { id: 'rebuild', label: 'Rebuild', meta: 'active recall', accent: 'mint', x: 355, y: 22 },
    ],
    edges: [
      ['recognize', 'connect'],
      ['connect', 'rebuild'],
    ],
  },
  'memory-hub': {
    nodes: [
      { id: 'family', label: 'Choose a family', meta: '12 canvases', accent: 'blue', x: 0, y: 22 },
      {
        id: 'rule',
        label: 'Protect the rule',
        meta: 'live catalog',
        accent: 'mint',
        x: 177,
        y: 78,
      },
      {
        id: 'scene',
        label: 'Reveal the scene',
        meta: 'active recall',
        accent: 'violet',
        x: 355,
        y: 22,
      },
    ],
    edges: [
      ['family', 'rule'],
      ['rule', 'scene'],
    ],
  },
  ...DATA_STRUCTURE_MEMORY_HUB_PREVIEWS,
  'memorize-dp': {
    nodes: [
      { id: 'state', label: 'State', meta: 'name the cell', accent: 'blue', x: 0, y: 22 },
      {
        id: 'transition',
        label: 'Transition',
        meta: 'reuse work',
        accent: 'violet',
        x: 177,
        y: 78,
      },
      { id: 'table', label: 'Table order', meta: '16 anchors', accent: 'mint', x: 355, y: 22 },
    ],
    edges: [
      ['state', 'transition'],
      ['transition', 'table'],
    ],
  },
  'dp-mind-map': {
    nodes: [
      { id: 'shape', label: 'State shape', meta: '7 routes', accent: 'blue', x: 0, y: 22 },
      {
        id: 'recipe',
        label: 'Base → move',
        meta: '16 Learn',
        accent: 'violet',
        x: 177,
        y: 78,
      },
      {
        id: 'horizon',
        label: 'DP horizon',
        meta: '23 beyond',
        accent: 'mint',
        x: 355,
        y: 22,
      },
    ],
    edges: [
      ['shape', 'recipe'],
      ['recipe', 'horizon'],
    ],
  },
  'chess-puzzle': {
    nodes: [
      { id: 'scan', label: 'Checks first', meta: 'force the reply', accent: 'amber', x: 0, y: 22 },
      { id: 'line', label: 'Calculate', meta: 'see the defense', accent: 'violet', x: 177, y: 78 },
      { id: 'finish', label: 'Finish', meta: '5 studies', accent: 'mint', x: 355, y: 22 },
    ],
    edges: [
      ['scan', 'line'],
      ['line', 'finish'],
    ],
  },
  'pattern-previews': {
    nodes: [
      { id: 'scan', label: 'Scan motifs', meta: '10 canvases', accent: 'blue', x: 0, y: 22 },
      { id: 'compare', label: 'Compare', meta: 'simple motion', accent: 'mint', x: 177, y: 78 },
      { id: 'ship', label: 'Ship one', meta: 'landing art', accent: 'violet', x: 355, y: 22 },
    ],
    edges: [
      ['scan', 'compare'],
      ['compare', 'ship'],
    ],
  },
  'sql-sandbox': {
    nodes: [
      {
        id: 'schema',
        label: 'SQLite / DuckDB',
        meta: 'in-browser Wasm',
        accent: 'blue',
        x: 0,
        y: 22,
      },
      {
        id: 'query',
        label: 'SELECT / JOIN',
        meta: 'columnar engine',
        accent: 'violet',
        x: 177,
        y: 78,
      },
      {
        id: 'result',
        label: 'Result table',
        meta: 'instant output',
        accent: 'mint',
        x: 355,
        y: 22,
      },
    ],
    edges: [
      ['schema', 'query'],
      ['query', 'result'],
    ],
  },
};
