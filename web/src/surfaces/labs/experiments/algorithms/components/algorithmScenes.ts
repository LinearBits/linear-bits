import type { Edge, Node } from '@xyflow/react';
import {
  actualChipRole,
  duplicateMissingInputs,
  expectedChipRole,
  record as recordDuplicateMissing,
  type DupMissChipRole,
  type DupMissState,
} from '@linear-anim/animations/src/imported/prepSimulators/problems/find-duplicate-and-missing';
import {
  cycleIndices,
  findDuplicateInputs,
  record as recordFindDuplicate,
  type DupState,
} from '@linear-anim/animations/src/imported/prepSimulators/problems/find-duplicate-number';

export type AlgorithmKind =
  | 'heap'
  | 'shortest-path'
  | 'dynamic-programming'
  | 'duplicate-missing'
  | 'floyd-duplicate';
type SceneState = 'idle' | 'queued' | 'visited' | 'active';

type SceneNodeData = {
  label: string;
  meta: string;
  state: SceneState;
  shape: 'circle' | 'cell' | 'array' | 'group';
  accent: 'amber' | 'violet' | 'pink' | 'mint' | 'cyan';
  items?: SceneNodeItem[];
};

type SceneNodeItem = {
  value: string;
  label?: string;
  tone?: 'active' | 'good' | 'bad';
  marker?: string;
};

export type AlgorithmSceneNode = Node<SceneNodeData, 'scene-node'>;

export type AlgorithmScene = {
  nodes: AlgorithmSceneNode[];
  edges: Edge[];
  status: string;
  result: string;
  caption?: string;
};

export type AlgorithmSample = {
  id: string;
  label: string;
};

const edge = (
  id: string,
  source: string,
  target: string,
  active: boolean,
  direction: 'vertical' | 'horizontal' = 'horizontal',
): Edge => ({
  id,
  source,
  target,
  sourceHandle: direction === 'vertical' ? 'source-bottom' : 'source-right',
  targetHandle: direction === 'vertical' ? 'target-top' : 'target-left',
  type: 'default',
  animated: active,
  className: active ? 'algorithm-scene-edge is-active' : 'algorithm-scene-edge',
  style: { strokeWidth: active ? 2.2 : 1.15, strokeDasharray: active ? '7 6' : '3 8' },
});

const HEAP_FRAMES = [
  [42, 29, 31, 12, 18, 23, 8],
  [42, 29, 31, 12, 18, 23, 46],
  [42, 29, 31, 12, 18, 23, 46],
  [42, 29, 46, 12, 18, 23, 31],
  [42, 29, 46, 12, 18, 23, 31],
  [46, 29, 42, 12, 18, 23, 31],
] as const;

const HEAP_ACTIVE = [
  ['heap-0'],
  ['heap-6'],
  ['heap-2', 'heap-6'],
  ['heap-2', 'heap-6'],
  ['heap-0', 'heap-2'],
  ['heap-0', 'heap-2'],
] as const;

function buildHeapScene(step: number): AlgorithmScene {
  const positions = [
    { x: 147, y: 0 },
    { x: 67, y: 83 },
    { x: 227, y: 83 },
    { x: 15, y: 166 },
    { x: 116, y: 166 },
    { x: 205, y: 166 },
    { x: 306, y: 166 },
  ];
  const values = HEAP_FRAMES[step] ?? HEAP_FRAMES[0];
  const activeIds = new Set<string>(HEAP_ACTIVE[step] ?? HEAP_ACTIVE[0]);
  const nodes = values.map<AlgorithmSceneNode>((value, index) => ({
    id: `heap-${index}`,
    type: 'scene-node',
    position: positions[index]!,
    data: {
      label: String(value),
      meta: index === 0 ? 'ROOT' : `i${index}`,
      state: activeIds.has(`heap-${index}`) ? 'active' : step > 0 ? 'visited' : 'idle',
      shape: 'circle',
      accent: 'amber',
    },
  }));
  const activeEdge = step === 2 || step === 3 ? 'heap-2-6' : step >= 4 ? 'heap-0-2' : '';
  const edges = [
    edge('heap-0-1', 'heap-0', 'heap-1', false, 'vertical'),
    edge('heap-0-2', 'heap-0', 'heap-2', activeEdge === 'heap-0-2', 'vertical'),
    edge('heap-1-3', 'heap-1', 'heap-3', false, 'vertical'),
    edge('heap-1-4', 'heap-1', 'heap-4', false, 'vertical'),
    edge('heap-2-5', 'heap-2', 'heap-5', false, 'vertical'),
    edge('heap-2-6', 'heap-2', 'heap-6', activeEdge === 'heap-2-6', 'vertical'),
  ];
  const statuses = [
    'Heap ready',
    'Insert 46',
    'Compare parent',
    'Lift to level 1',
    'Compare root',
    'Max heap restored',
  ];
  return {
    nodes,
    edges,
    status: statuses[step] ?? statuses[0]!,
    result: step === 5 ? '46 at root' : 'sift up',
  };
}

function buildShortestPathScene(step: number): AlgorithmScene {
  const positions: Record<string, { x: number; y: number }> = {
    A: { x: 0, y: 95 },
    B: { x: 105, y: 16 },
    C: { x: 105, y: 176 },
    D: { x: 220, y: 95 },
    E: { x: 315, y: 176 },
    F: { x: 330, y: 50 },
  };
  const path = ['A', 'C', 'D', 'F'];
  const visitedCount = Math.min(4, Math.max(1, step));
  const activeId = path[Math.min(step, path.length - 1)]!;
  const queued = new Set(step < 2 ? ['B', 'C'] : step < 4 ? ['B', 'E', 'F'] : ['E']);
  const nodes = Object.entries(positions).map<AlgorithmSceneNode>(([id, position]) => ({
    id,
    type: 'scene-node',
    position,
    data: {
      label: id,
      meta: id === 'A' ? '0' : id === 'C' ? '2' : id === 'D' ? '5' : id === 'F' ? '7' : '∞',
      state:
        id === activeId
          ? 'active'
          : path.slice(0, visitedCount).includes(id)
            ? 'visited'
            : queued.has(id)
              ? 'queued'
              : 'idle',
      shape: 'circle',
      accent: 'violet',
    },
  }));
  const activeSegments = new Set<string>();
  if (step >= 1) activeSegments.add('A-C');
  if (step >= 2) activeSegments.add('C-D');
  if (step >= 3) activeSegments.add('D-F');
  const pairs = [
    ['A', 'B'],
    ['A', 'C'],
    ['B', 'D'],
    ['C', 'D'],
    ['C', 'E'],
    ['D', 'F'],
    ['E', 'F'],
  ] as const;
  const edges = pairs.map(([source, target]) =>
    edge(`${source}-${target}`, source, target, activeSegments.has(`${source}-${target}`)),
  );
  const statuses = [
    'Choose source A',
    'Settle C',
    'Relax D',
    'Reach F',
    'Verify route',
    'Shortest path locked',
  ];
  return {
    nodes,
    edges,
    status: statuses[step] ?? statuses[0]!,
    result: step >= 3 ? 'A → C → D → F' : 'frontier open',
  };
}

const DP_VALUES = [1, 1, 1, 1, 1, 2, 3, 4, 1, 3, 6, 10, 1, 4, 10, 20];

function buildDynamicProgrammingScene(step: number): AlgorithmScene {
  const revealCounts = [1, 3, 6, 10, 13, 16];
  const revealed = revealCounts[step] ?? 1;
  const nodes: AlgorithmSceneNode[] = DP_VALUES.map((value, index) => {
    const row = Math.floor(index / 4);
    const column = index % 4;
    return {
      id: `cell-${row}-${column}`,
      type: 'scene-node',
      position: { x: column * 91 + 27, y: row * 61 + 10 },
      data: {
        label: index < revealed ? String(value) : '·',
        meta: `${row},${column}`,
        state:
          index === revealed - 1
            ? 'active'
            : index < revealed
              ? 'visited'
              : index < revealed + 3
                ? 'queued'
                : 'idle',
        shape: 'cell',
        accent: 'pink',
      },
    };
  });
  const edges: Edge[] = [];
  for (let row = 0; row < 4; row += 1) {
    for (let column = 0; column < 4; column += 1) {
      const current = row * 4 + column;
      if (column < 3) {
        const next = current + 1;
        edges.push(
          edge(
            `cell-h-${current}`,
            `cell-${row}-${column}`,
            `cell-${row}-${column + 1}`,
            next < revealed,
          ),
        );
      }
      if (row < 3) {
        const next = current + 4;
        edges.push(
          edge(
            `cell-v-${current}`,
            `cell-${row}-${column}`,
            `cell-${row + 1}-${column}`,
            next < revealed,
            'vertical',
          ),
        );
      }
    }
  }
  const statuses = [
    'Seed base case',
    'Fill first row',
    'Reuse neighbors',
    'Advance frontier',
    'Resolve final row',
    'Table complete',
  ];
  return {
    nodes,
    edges,
    status: statuses[step] ?? statuses[0]!,
    result: step === 5 ? '20 unique paths' : `${revealed}/16 cells`,
  };
}

const DUPLICATE_MISSING_SCENARIOS = duplicateMissingInputs.map((sample) => ({
  id: sample.id,
  label: `[${sample.value.nums.join(' ')}]`,
  frames: recordDuplicateMissing(sample.value),
}));

const DUPLICATE_MISSING_SAMPLES: AlgorithmSample[] = DUPLICATE_MISSING_SCENARIOS.map(
  ({ id, label }) => ({ id, label }),
);

const DUPLICATE_MOVE_STATUS: Record<string, string> = {
  INIT: 'Show both rows',
  XOR_RANGE: 'Fold one expected value',
  XOR_NUMS: 'Fold one array value',
  RIGHT_BIT: 'Isolate the differing bit',
  BUCKET_RANGE: 'Route one expected value',
  BUCKET_NUMS: 'Route one array value',
  SCAN: 'Check one array value',
  DECIDE: 'Classify the surviving pair',
  DONE: 'Duplicate and missing found',
};

function sceneItem(
  value: string,
  label?: string,
  tone?: SceneNodeItem['tone'],
  marker?: string,
): SceneNodeItem {
  const item: SceneNodeItem = { value };
  if (label !== undefined) item.label = label;
  if (tone !== undefined) item.tone = tone;
  if (marker !== undefined) item.marker = marker;
  return item;
}

function buildDuplicateMissingScene(step: number, sampleIndex: number): AlgorithmScene {
  const scenario = DUPLICATE_MISSING_SCENARIOS[sampleIndex] ?? DUPLICATE_MISSING_SCENARIOS[0]!;
  const frameIndex = Math.max(0, Math.min(step, scenario.frames.length - 1));
  const frame = scenario.frames[frameIndex]!;
  const s: DupMissState = frame.state;
  const move = frame.move.type;
  const phaseRank = {
    init: 0,
    xorAll: 1,
    split: 2,
    bucket: 3,
    decide: 4,
    done: 5,
  }[s.phase];
  const stateFor = (stage: number, active: boolean): SceneState => {
    if (active) return 'active';
    if (phaseRank > stage) return 'visited';
    if (phaseRank + 1 === stage) return 'queued';
    return 'idle';
  };
  const node = (
    id: string,
    label: string,
    meta: string,
    x: number,
    y: number,
    state: SceneState,
    shape: SceneNodeData['shape'] = 'cell',
    items?: SceneNodeItem[],
  ): AlgorithmSceneNode => {
    const data: SceneNodeData = { label, meta, state, shape, accent: 'mint' };
    if (items !== undefined) data.items = items;
    return {
      id,
      type: 'scene-node',
      position: { x, y },
      data,
      style: { width: shape === 'array' ? 194 : shape === 'group' ? 92 : 88 },
    };
  };
  const toneFor = (role: DupMissChipRole): SceneNodeItem['tone'] | undefined => {
    if (role === 'folded' || role === 'seek') return 'active';
    if (role === 'hole' || role === 'miss') return 'good';
    if (role === 'extra' || role === 'dup') return 'bad';
    return undefined;
  };
  const markerFor = (role: DupMissChipRole): string | undefined => {
    if (role === 'gone') return '×';
    if (role === 'plain' || role === 'folded') return undefined;
    return role;
  };
  const chipItem = (value: number, role: DupMissChipRole) =>
    sceneItem(String(value), undefined, toneFor(role), markerFor(role));
  const showBuckets = s.phase === 'bucket' || s.phase === 'decide' || s.phase === 'done';
  const rowWidth = Math.max(194, s.n * 46);
  const sideX = rowWidth + 24;
  const nodes: AlgorithmSceneNode[] = [
    node(
      'expected',
      'expected',
      s.cancelled && s.hole !== null ? `hole ${s.hole}` : 'EXPECTED',
      0,
      0,
      stateFor(1, move === 'XOR_RANGE' || move === 'BUCKET_RANGE'),
      'array',
      Array.from({ length: s.n }, (_, index) =>
        chipItem(index + 1, expectedChipRole(s, index + 1)),
      ),
    ),
    node(
      'actual',
      'actual',
      s.cancelled && s.extra !== null ? `extra ${s.extra}` : `ARRAY · n=${s.n}`,
      0,
      78,
      stateFor(
        0,
        move === 'INIT' || move === 'XOR_NUMS' || move === 'BUCKET_NUMS' || move === 'SCAN',
      ),
      'array',
      s.nums.map((value, index) => chipItem(value, actualChipRole(s, index))),
    ),
    node(
      'xor',
      s.cancelled && s.extra !== null && s.hole !== null
        ? `${s.extra} XOR ${s.hole}`
        : `${s.xorAll}`,
      s.cancelled ? 'PAIRS CANCELLED' : 'XOR ACCUMULATOR',
      sideX,
      0,
      stateFor(1, move === 'XOR_RANGE' || move === 'XOR_NUMS'),
    ),
    node(
      'bit',
      s.rightBit === null ? '—' : String(s.rightBit),
      'LOWEST SET BIT',
      sideX,
      78,
      stateFor(2, move === 'RIGHT_BIT'),
    ),
    node(
      'buckets',
      'buckets',
      s.rightBit === null ? 'XOR PARTITION' : `PARTITION · BIT ${s.rightBit}`,
      sideX + 128,
      0,
      stateFor(3, move === 'BUCKET_RANGE' || move === 'BUCKET_NUMS'),
      'group',
      [
        sceneItem(
          showBuckets ? String(s.x) : '—',
          'X',
          s.bucketSide === 'x' && s.phase === 'bucket' ? 'active' : undefined,
        ),
        sceneItem(
          showBuckets ? String(s.y) : '—',
          'Y',
          s.bucketSide === 'y' && s.phase === 'bucket' ? 'active' : undefined,
        ),
      ],
    ),
    node(
      'answer',
      'answer',
      'CLASSIFY BY PRESENCE',
      sideX + 128,
      108,
      stateFor(4, move === 'DECIDE' || move === 'DONE'),
      'group',
      [
        sceneItem(s.dup === null ? '…' : String(s.dup), 'DUP', s.dup === null ? undefined : 'bad'),
        sceneItem(
          s.missing === null ? '…' : String(s.missing),
          'MISS',
          s.missing === null ? undefined : 'good',
        ),
      ],
    ),
  ];
  nodes[0]!.style = { width: rowWidth };
  nodes[1]!.style = { width: rowWidth };
  nodes[2]!.style = { width: 112 };
  nodes[3]!.style = { width: 112 };
  const edges = [
    edge('actual-xor', 'actual', 'xor', move === 'XOR_NUMS'),
    edge('expected-xor', 'expected', 'xor', move === 'XOR_RANGE'),
    edge('xor-bit', 'xor', 'bit', move === 'RIGHT_BIT', 'vertical'),
    edge('bit-buckets', 'bit', 'buckets', move === 'RIGHT_BIT'),
    edge('actual-buckets', 'actual', 'buckets', move === 'BUCKET_NUMS'),
    edge('expected-buckets', 'expected', 'buckets', move === 'BUCKET_RANGE'),
    edge('buckets-answer', 'buckets', 'answer', move === 'DECIDE' || move === 'DONE', 'vertical'),
  ];
  return {
    nodes,
    edges,
    status: DUPLICATE_MOVE_STATUS[move] ?? move,
    result: frame.move.note,
    caption: frame.move.caption,
  };
}

const FLOYD_DUPLICATE_SCENARIOS = findDuplicateInputs.map((sample) => ({
  id: sample.id,
  label: `[${sample.value.nums.join(',')}]`,
  frames: recordFindDuplicate(sample.value),
}));

const FLOYD_DUPLICATE_SAMPLES: AlgorithmSample[] = FLOYD_DUPLICATE_SCENARIOS.map(
  ({ id, label }) => ({ id, label }),
);

const FLOYD_MOVE_STATUS: Record<string, string> = {
  INIT: 'Seed tortoise & hare',
  STEP1: 'Race inside the jump graph',
  MEET: 'Pointers collide in the cycle',
  RESET: 'Reset tortoise to the stem',
  STEP2: 'Walk both one hop',
  FOUND: 'Cycle entrance = duplicate',
};

function buildFloydDuplicateScene(step: number, sampleIndex: number): AlgorithmScene {
  const scenario = FLOYD_DUPLICATE_SCENARIOS[sampleIndex] ?? FLOYD_DUPLICATE_SCENARIOS[0]!;
  const frameIndex = Math.max(0, Math.min(step, scenario.frames.length - 1));
  const frame = scenario.frames[frameIndex]!;
  const s: DupState = frame.state;
  const move = frame.move.type;
  const cycle = cycleIndices(s.nums);
  const nodes = s.nums.map<AlgorithmSceneNode>((value, index) => {
    const isSlow = s.slow === index;
    const isFast = s.fast === index;
    const isDup = s.result !== null && index === s.result;
    return {
      id: `floyd-${index}`,
      type: 'scene-node',
      position: { x: index * 54, y: 28 },
      data: {
        label: String(value),
        meta:
          isSlow && isFast
            ? `i${index} · S/F`
            : isSlow
              ? `i${index} · S`
              : isFast
                ? `i${index} · F`
                : `i${index}`,
        state: isSlow || isFast || isDup ? 'active' : cycle.has(index) ? 'visited' : 'idle',
        shape: 'circle',
        accent: 'cyan',
      },
      style: { width: 44 },
    };
  });
  const edges = s.nums.map((target, source) => {
    const intoSlow = target === s.slow;
    const intoFast = target === s.fast;
    const active = intoSlow || intoFast;
    return edge(
      `floyd-${source}-${target}`,
      `floyd-${source}`,
      `floyd-${target}`,
      active,
      target >= source ? 'horizontal' : 'vertical',
    );
  });
  return {
    nodes,
    edges,
    status: FLOYD_MOVE_STATUS[move] ?? move,
    result: frame.move.note,
    caption: frame.move.caption,
  };
}

export function getAlgorithmSamples(kind: AlgorithmKind): readonly AlgorithmSample[] {
  if (kind === 'duplicate-missing') return DUPLICATE_MISSING_SAMPLES;
  if (kind === 'floyd-duplicate') return FLOYD_DUPLICATE_SAMPLES;
  return [];
}

export function getAlgorithmFrameCount(kind: AlgorithmKind, sampleIndex = 0): number {
  if (kind === 'duplicate-missing') {
    return (DUPLICATE_MISSING_SCENARIOS[sampleIndex] ?? DUPLICATE_MISSING_SCENARIOS[0]!).frames
      .length;
  }
  if (kind === 'floyd-duplicate') {
    return (FLOYD_DUPLICATE_SCENARIOS[sampleIndex] ?? FLOYD_DUPLICATE_SCENARIOS[0]!).frames.length;
  }
  return 6;
}

export function buildAlgorithmScene(
  kind: AlgorithmKind,
  step: number,
  sampleIndex = 0,
): AlgorithmScene {
  if (kind === 'heap') return buildHeapScene(step);
  if (kind === 'shortest-path') return buildShortestPathScene(step);
  if (kind === 'dynamic-programming') return buildDynamicProgrammingScene(step);
  if (kind === 'floyd-duplicate') return buildFloydDuplicateScene(step, sampleIndex);
  return buildDuplicateMissingScene(step, sampleIndex);
}
