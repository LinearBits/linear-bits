import type { ComponentType, SVGProps } from 'react';
import {
  BinaryIcon,
  BracketsIcon,
  GitBranchIcon,
  ListStartIcon,
  MapIcon,
  NetworkIcon,
  SearchIcon,
  Share2Icon,
  Table2Icon,
  TreesIcon,
  VariableIcon,
  WorkflowIcon,
} from 'lucide-react';

export type VisualIcon = ComponentType<SVGProps<SVGSVGElement>>;
export type NodeShape = 'circle' | 'diamond' | 'pill' | 'rect';

export interface VisualNode {
  id: string;
  label: string;
  x: number;
  y: number;
  shape?: NodeShape;
}

export interface VisualEdge {
  from: string;
  to: string;
  label?: string;
  bend?: number;
  dashed?: boolean;
}

export interface TopicVisual {
  kind: string;
  kicker: string;
  caption: string;
  focusNodeId: string;
  icon: VisualIcon;
  nodes: VisualNode[];
  edges: VisualEdge[];
}

export const GO_LESSON_VISUAL_TOPIC_IDS = [
  'go-values-types',
  'go-arrays-slices',
  'go-maps-sets',
  'go-control-flow',
  'go-functions-recursion',
  'go-structs-pointers',
  'go-stacks-queues',
  'go-sorting-searching',
  'go-heaps-union-find',
  'go-graphs-traversal',
  'go-dp-backtracking',
  'go-bits-math-strings',
] as const;

export type GoLessonVisualTopicId = (typeof GO_LESSON_VISUAL_TOPIC_IDS)[number];

export const TOPIC_VISUALS: Record<GoLessonVisualTopicId, TopicVisual> = {
  'go-values-types': {
    kind: 'typed-value',
    kicker: 'Value → type → operation',
    caption: 'A value becomes useful when its type makes valid operations explicit.',
    focusNodeId: 'type',
    icon: VariableIcon,
    nodes: [
      { id: 'value', label: '42', x: 48, y: 74, shape: 'circle' },
      { id: 'type', label: 'int', x: 176, y: 74, shape: 'pill' },
      { id: 'result', label: '84', x: 312, y: 74, shape: 'circle' },
    ],
    edges: [
      { from: 'value', to: 'type', label: 'bind' },
      { from: 'type', to: 'result', label: 'operate' },
    ],
  },
  'go-arrays-slices': {
    kind: 'slice-window',
    kicker: 'Indexed storage + visible positions',
    caption: 'An indexed container keeps ordered values and supports scans, updates, and growth.',
    focusNodeId: 'two',
    icon: BracketsIcon,
    nodes: [
      { id: 'zero', label: '[0]', x: 44, y: 82, shape: 'rect' },
      { id: 'one', label: '[1]', x: 128, y: 82, shape: 'rect' },
      { id: 'two', label: '[2]', x: 212, y: 82, shape: 'rect' },
      { id: 'grow', label: 'grow', x: 310, y: 42, shape: 'pill' },
    ],
    edges: [
      { from: 'zero', to: 'one' },
      { from: 'one', to: 'two' },
      { from: 'two', to: 'grow', label: 'grow', bend: -18 },
    ],
  },
  'go-maps-sets': {
    kind: 'key-bucket',
    kicker: 'Key → lookup → value or membership',
    caption: 'A keyed container maps a lookup key to stored state or a membership answer.',
    focusNodeId: 'bucket',
    icon: MapIcon,
    nodes: [
      { id: 'key', label: 'key', x: 44, y: 74, shape: 'pill' },
      { id: 'bucket', label: 'table', x: 164, y: 74, shape: 'diamond' },
      { id: 'value', label: 'value', x: 300, y: 42, shape: 'pill' },
      { id: 'present', label: 'present', x: 300, y: 108, shape: 'circle' },
    ],
    edges: [
      { from: 'key', to: 'bucket', label: 'lookup' },
      { from: 'bucket', to: 'value', bend: -16 },
      { from: 'bucket', to: 'present', bend: 16 },
    ],
  },
  'go-control-flow': {
    kind: 'branch-loop',
    kicker: 'Test → choose → repeat',
    caption: 'Control flow narrows the next valid step, then loops while the invariant holds.',
    focusNodeId: 'test',
    icon: GitBranchIcon,
    nodes: [
      { id: 'test', label: 'condition', x: 62, y: 74, shape: 'diamond' },
      { id: 'yes', label: 'true', x: 206, y: 40, shape: 'pill' },
      { id: 'no', label: 'false', x: 206, y: 110, shape: 'pill' },
      { id: 'next', label: 'next', x: 318, y: 74, shape: 'circle' },
    ],
    edges: [
      { from: 'test', to: 'yes', label: 'yes', bend: -12 },
      { from: 'test', to: 'no', label: 'no', bend: 12 },
      { from: 'yes', to: 'next', bend: 12 },
      { from: 'no', to: 'next', bend: -12 },
    ],
  },
  'go-functions-recursion': {
    kind: 'call-stack',
    kicker: 'Arguments → frames → return',
    caption: 'Each call owns a frame; a base case starts the return path.',
    focusNodeId: 'base',
    icon: WorkflowIcon,
    nodes: [
      { id: 'input', label: 'solve(n)', x: 48, y: 48, shape: 'pill' },
      { id: 'call', label: 'n − 1', x: 152, y: 74, shape: 'rect' },
      { id: 'base', label: 'base', x: 248, y: 100, shape: 'rect' },
      { id: 'return', label: 'result', x: 322, y: 42, shape: 'circle' },
    ],
    edges: [
      { from: 'input', to: 'call', label: 'call', bend: 10 },
      { from: 'call', to: 'base', bend: 10 },
      { from: 'base', to: 'return', label: 'return', bend: -32 },
    ],
  },
  'go-structs-pointers': {
    kind: 'pointer-chain',
    kicker: 'Reference → node → next',
    caption: 'References connect shared nodes; an empty reference ends the chain.',
    focusNodeId: 'node-a',
    icon: Share2Icon,
    nodes: [
      { id: 'head', label: 'head', x: 38, y: 74, shape: 'pill' },
      { id: 'node-a', label: 'value · next', x: 148, y: 74, shape: 'rect' },
      { id: 'node-b', label: 'value · next', x: 266, y: 74, shape: 'rect' },
      { id: 'empty', label: 'empty', x: 338, y: 74, shape: 'circle' },
    ],
    edges: [
      { from: 'head', to: 'node-a' },
      { from: 'node-a', to: 'node-b' },
      { from: 'node-b', to: 'empty' },
    ],
  },
  'go-stacks-queues': {
    kind: 'linear-buffer',
    kicker: 'Push at an end; move a boundary',
    caption:
      'A linear container becomes a stack or queue through disciplined end and front operations.',
    focusNodeId: 'b',
    icon: ListStartIcon,
    nodes: [
      { id: 'push', label: 'push', x: 42, y: 42, shape: 'pill' },
      { id: 'a', label: 'A', x: 112, y: 84, shape: 'rect' },
      { id: 'b', label: 'B', x: 190, y: 84, shape: 'rect' },
      { id: 'c', label: 'C', x: 268, y: 84, shape: 'rect' },
      { id: 'pop', label: 'pop', x: 330, y: 42, shape: 'pill' },
    ],
    edges: [
      { from: 'push', to: 'a', bend: 16 },
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'pop', bend: -16 },
    ],
  },
  'go-sorting-searching': {
    kind: 'ordered-probe',
    kicker: 'Order → probe → shrink',
    caption: 'Ordering creates a monotonic boundary that each comparison can cut in half.',
    focusNodeId: 'mid',
    icon: SearchIcon,
    nodes: [
      { id: 'low', label: 'low', x: 48, y: 92, shape: 'rect' },
      { id: 'mid', label: 'mid', x: 154, y: 52, shape: 'diamond' },
      { id: 'high', label: 'high', x: 260, y: 92, shape: 'rect' },
      { id: 'answer', label: 'first ✓', x: 326, y: 38, shape: 'pill' },
    ],
    edges: [
      { from: 'low', to: 'mid', label: 'probe', bend: -12 },
      { from: 'high', to: 'mid', bend: 12 },
      { from: 'mid', to: 'answer', label: 'bound', bend: -18 },
    ],
  },
  'go-heaps-union-find': {
    kind: 'rooted-tree',
    kicker: 'Root carries the strongest invariant',
    caption:
      'Tree-shaped parents keep the next priority or component representative cheap to find.',
    focusNodeId: 'root',
    icon: TreesIcon,
    nodes: [
      { id: 'root', label: 'root', x: 180, y: 34, shape: 'circle' },
      { id: 'left', label: 'child', x: 92, y: 104, shape: 'circle' },
      { id: 'right', label: 'child', x: 268, y: 104, shape: 'circle' },
      { id: 'leaf', label: 'node', x: 340, y: 128, shape: 'circle' },
    ],
    edges: [
      { from: 'root', to: 'left' },
      { from: 'root', to: 'right' },
      { from: 'right', to: 'leaf', label: 'parent' },
    ],
  },
  'go-graphs-traversal': {
    kind: 'graph-frontier',
    kicker: 'Seed → frontier → visited',
    caption: 'Traversal repeatedly moves nodes from a frontier into the visited region.',
    focusNodeId: 'frontier-a',
    icon: NetworkIcon,
    nodes: [
      { id: 'start', label: 'start', x: 48, y: 76, shape: 'circle' },
      { id: 'frontier-a', label: 'frontier', x: 158, y: 40, shape: 'pill' },
      { id: 'frontier-b', label: 'next', x: 158, y: 112, shape: 'circle' },
      { id: 'visited', label: 'visited', x: 300, y: 76, shape: 'pill' },
    ],
    edges: [
      { from: 'start', to: 'frontier-a', bend: -12 },
      { from: 'start', to: 'frontier-b', bend: 12 },
      { from: 'frontier-a', to: 'visited', bend: 12 },
      { from: 'frontier-b', to: 'visited', bend: -12 },
    ],
  },
  'go-dp-backtracking': {
    kind: 'state-transition',
    kicker: 'State → choice → reuse or undo',
    caption: 'Name the state once, then either cache its answer or undo the explored choice.',
    focusNodeId: 'choice',
    icon: Table2Icon,
    nodes: [
      { id: 'state', label: 'state', x: 46, y: 74, shape: 'rect' },
      { id: 'choice', label: 'choose', x: 160, y: 42, shape: 'diamond' },
      { id: 'solve', label: 'solve', x: 278, y: 42, shape: 'rect' },
      { id: 'undo', label: 'undo', x: 160, y: 112, shape: 'pill' },
      { id: 'memo', label: 'memo', x: 324, y: 112, shape: 'pill' },
    ],
    edges: [
      { from: 'state', to: 'choice' },
      { from: 'choice', to: 'solve' },
      { from: 'solve', to: 'memo', bend: 18 },
      { from: 'solve', to: 'undo', label: 'backtrack', bend: 32 },
      { from: 'undo', to: 'state', bend: 20, dashed: true },
    ],
  },
  'go-bits-math-strings': {
    kind: 'representation-pipeline',
    kicker: 'Representation → transform → result',
    caption: 'Bits, bytes, characters, and wide numbers make the stored representation explicit.',
    focusNodeId: 'transform',
    icon: BinaryIcon,
    nodes: [
      { id: 'input', label: 'input', x: 42, y: 74, shape: 'pill' },
      { id: 'bits', label: '0101', x: 140, y: 74, shape: 'rect' },
      { id: 'transform', label: 'mask', x: 242, y: 74, shape: 'diamond' },
      { id: 'output', label: 'result', x: 332, y: 74, shape: 'circle' },
    ],
    edges: [
      { from: 'input', to: 'bits', label: 'encode' },
      { from: 'bits', to: 'transform', label: 'apply' },
      { from: 'transform', to: 'output' },
    ],
  },
};

export const FALLBACK_VISUAL = TOPIC_VISUALS['go-values-types'];

export const MICRO_TOPIC_VISUAL_ALIASES: Record<string, GoLessonVisualTopicId> = {
  'java-values-types': 'go-values-types',
  'java-arrays-lists': 'go-arrays-slices',
  'java-maps-sets': 'go-maps-sets',
  'java-control-flow': 'go-control-flow',
  'java-methods-recursion': 'go-functions-recursion',
  'java-classes-references': 'go-structs-pointers',
  'java-stacks-queues': 'go-stacks-queues',
  'java-sorting-searching': 'go-sorting-searching',
  'java-heaps-union-find': 'go-heaps-union-find',
  'java-graphs-traversal': 'go-graphs-traversal',
  'java-dp-backtracking': 'go-dp-backtracking',
  'java-bits-math-strings': 'go-bits-math-strings',
  'python-values-types': 'go-values-types',
  'python-lists-grids': 'go-arrays-slices',
  'python-lists-tuples': 'go-arrays-slices',
  'python-dicts-sets': 'go-maps-sets',
  'python-control-flow': 'go-control-flow',
  'python-functions-recursion': 'go-functions-recursion',
  'python-classes-references': 'go-structs-pointers',
  'python-stacks-queues': 'go-stacks-queues',
  'python-sorting-searching': 'go-sorting-searching',
  'python-heaps-union-find': 'go-heaps-union-find',
  'python-graphs-traversal': 'go-graphs-traversal',
  'python-dp-backtracking': 'go-dp-backtracking',
  'python-bits-math-strings': 'go-bits-math-strings',
};
