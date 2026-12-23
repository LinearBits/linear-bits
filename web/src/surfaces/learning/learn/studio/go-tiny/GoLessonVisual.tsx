import { useId, type ComponentType, type SVGProps } from 'react';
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
import { MicroCodingLogoMark } from '@/content/microCodingLogos';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

export interface GoLessonVisualProps {
  lessonId: string;
  topicId: string;
  title: string;
  rows: string[][];
  languageLabel?: string;
}

type VisualIcon = ComponentType<SVGProps<SVGSVGElement>>;
type NodeShape = 'circle' | 'diamond' | 'pill' | 'rect';

interface VisualNode {
  id: string;
  label: string;
  x: number;
  y: number;
  shape?: NodeShape;
}

interface VisualEdge {
  from: string;
  to: string;
  label?: string;
  bend?: number;
  dashed?: boolean;
}

interface TopicVisual {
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

type GoLessonVisualTopicId = (typeof GO_LESSON_VISUAL_TOPIC_IDS)[number];

const TOPIC_VISUALS: Record<GoLessonVisualTopicId, TopicVisual> = {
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

const FALLBACK_VISUAL = TOPIC_VISUALS['go-values-types'];

const MICRO_TOPIC_VISUAL_ALIASES: Record<string, GoLessonVisualTopicId> = {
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

function plainInline(value: string): string {
  return value
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();
}

const DIAGRAM_WIDTH = 380;
const DIAGRAM_PAD_Y = 6;

const SHAPE_HALF = {
  circle: { x: 23, y: 23 },
  diamond: { x: 34, y: 25 },
  pill: { x: 34, y: 18 },
  rect: { x: 42, y: 18 },
} as const;

function nodeBoundary(node: VisualNode): number {
  return node.shape === 'circle'
    ? 24
    : node.shape === 'diamond'
      ? 34
      : node.shape === 'pill'
        ? 35
        : 43;
}

function pathFor(edge: VisualEdge, nodes: VisualNode[]): string {
  const from = nodes.find((node) => node.id === edge.from);
  const to = nodes.find((node) => node.id === edge.to);
  if (!from || !to) return '';
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const unitX = dx / distance;
  const unitY = dy / distance;
  const startX = from.x + unitX * nodeBoundary(from);
  const startY = from.y + unitY * nodeBoundary(from);
  const endX = to.x - unitX * nodeBoundary(to);
  const endY = to.y - unitY * nodeBoundary(to);
  if (!edge.bend) return `M ${startX} ${startY} L ${endX} ${endY}`;
  const midpointX = (startX + endX) / 2;
  const midpointY = (startY + endY) / 2 + edge.bend;
  return `M ${startX} ${startY} Q ${midpointX} ${midpointY} ${endX} ${endY}`;
}

/** Crop the shared canvas height to the inked content so diagrams aren't letterboxed. */
function diagramViewBox(nodes: VisualNode[], edges: VisualEdge[]): string {
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const node of nodes) {
    const half = SHAPE_HALF[node.shape ?? 'rect'];
    minY = Math.min(minY, node.y - half.y);
    maxY = Math.max(maxY, node.y + half.y);
  }

  for (const edge of edges) {
    const from = nodes.find((node) => node.id === edge.from);
    const to = nodes.find((node) => node.id === edge.to);
    if (!from || !to) continue;
    if (edge.bend) {
      const midpointY = (from.y + to.y) / 2 + edge.bend;
      minY = Math.min(minY, midpointY);
      maxY = Math.max(maxY, midpointY);
    }
    if (edge.label) {
      const labelY = (from.y + to.y) / 2 + (edge.bend ?? 0) - 5;
      // fontSize 8.5 ≈ ±5 vertical extent around the baseline
      minY = Math.min(minY, labelY - 8);
      maxY = Math.max(maxY, labelY + 2);
    }
  }

  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return `0 0 ${DIAGRAM_WIDTH} 150`;
  }

  const top = Math.max(0, minY - DIAGRAM_PAD_Y);
  const bottom = maxY + DIAGRAM_PAD_Y;
  return `0 ${top} ${DIAGRAM_WIDTH} ${Math.max(bottom - top, 1)}`;
}

function NodeGlyph({ node, active }: { node: VisualNode; active: boolean }) {
  const fill = active ? 'color-mix(in srgb, var(--accent) 18%, var(--panel))' : 'var(--panel)';
  const stroke = active ? 'var(--accent)' : 'var(--border-strong)';
  const common = { fill, stroke, strokeWidth: active ? 2 : 1.25 };

  return (
    <g data-active={active ? 'true' : undefined}>
      {node.shape === 'circle' ? (
        <circle cx={node.x} cy={node.y} r="23" {...common} />
      ) : node.shape === 'diamond' ? (
        <path
          d={`M ${node.x} ${node.y - 25} L ${node.x + 34} ${node.y} L ${node.x} ${
            node.y + 25
          } L ${node.x - 34} ${node.y} Z`}
          {...common}
        />
      ) : (
        <rect
          x={node.x - (node.shape === 'pill' ? 34 : 42)}
          y={node.y - 18}
          width={node.shape === 'pill' ? 68 : 84}
          height="36"
          rx={node.shape === 'pill' ? 18 : 8}
          {...common}
        />
      )}
      <text
        x={node.x}
        y={node.y + 4}
        textAnchor="middle"
        fill="var(--ink)"
        fontSize="10.5"
        fontWeight={active ? 700 : 600}
      >
        {node.label}
      </text>
    </g>
  );
}

export function GoLessonVisual({
  lessonId,
  topicId,
  title,
  rows,
  languageLabel = 'Go',
}: GoLessonVisualProps) {
  const rawId = useId();
  const svgTitleId = `${rawId.replace(/:/g, '')}-title`;
  const svgDescriptionId = `${rawId.replace(/:/g, '')}-description`;
  const markerId = `${rawId.replace(/:/g, '')}-arrow`;
  const visualTopicId = MICRO_TOPIC_VISUAL_ALIASES[topicId] ?? (topicId as GoLessonVisualTopicId);
  const config = TOPIC_VISUALS[visualTopicId] ?? FALLBACK_VISUAL;
  const syntaxRows = rows.slice(1).filter((row) => row.some((cell) => cell.trim().length > 0));
  const TopicIcon = config.icon;

  return (
    <section
      className="go-lesson-visual grid min-w-0 gap-1.5 rounded-xl border border-edge bg-panel2/30 p-2 shadow-[var(--shadow-sm)]"
      data-lesson={lessonId}
      data-topic={topicId}
      data-visual-kind={config.kind}
      data-focus-node={config.focusNodeId}
      aria-label={`${languageLabel} concept visual for ${title}`}
    >
      <figure className="go-lesson-visual__model min-w-0 overflow-hidden rounded-lg border border-edge/80 bg-panel">
        <div className="go-lesson-visual__model-head flex items-center gap-1.5 border-b border-edge/70 px-2 py-1">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-accentbg text-accent">
            <TopicIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p
              className={cn('font-bold uppercase tracking-[0.14em] text-accent', chromeText['2xs'])}
            >
              Mental model
            </p>
            <p className={cn('go-lesson-visual__kicker font-semibold text-ink', chromeText['2xs'])}>
              {config.kicker}
            </p>
          </div>
        </div>

        <svg
          className="go-lesson-visual__diagram block h-auto w-full"
          viewBox={diagramViewBox(config.nodes, config.edges)}
          role="img"
          aria-labelledby={`${svgTitleId} ${svgDescriptionId}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <title id={svgTitleId}>Visual model: {title}</title>
          <desc id={svgDescriptionId}>{config.caption}</desc>
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--accent)" />
            </marker>
          </defs>

          {config.edges.map((edge) => {
            const from = config.nodes.find((node) => node.id === edge.from);
            const to = config.nodes.find((node) => node.id === edge.to);
            const labelX = from && to ? (from.x + to.x) / 2 : 0;
            const labelY = from && to ? (from.y + to.y) / 2 + (edge.bend ?? 0) - 5 : 0;
            return (
              <g key={`${edge.from}-${edge.to}`}>
                <path
                  d={pathFor(edge, config.nodes)}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="1.5"
                  strokeDasharray={edge.dashed ? '4 4' : undefined}
                  markerEnd={`url(#${markerId})`}
                  opacity="0.8"
                />
                {edge.label ? (
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor="middle"
                    fill="var(--ink3)"
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    {edge.label}
                  </text>
                ) : null}
              </g>
            );
          })}

          {config.nodes.map((node) => (
            <NodeGlyph key={node.id} node={node} active={node.id === config.focusNodeId} />
          ))}
        </svg>

        <figcaption
          className={cn(
            'go-lesson-visual__model-caption border-t border-edge/70 px-2 py-1 text-ink3',
            chromeText['2xs'],
            'leading-snug',
          )}
        >
          {config.caption}
        </figcaption>
      </figure>

      <div className="go-lesson-visual__syntax min-w-0 overflow-hidden rounded-lg border border-edge/80 bg-panel">
        <div className="go-lesson-visual__syntax-head flex items-center gap-1.5 border-b border-edge/70 px-2 py-1">
          <MicroCodingLogoMark language={languageLabel} className="h-4 w-4 shrink-0" />
          <h3 className={cn('font-bold uppercase tracking-[0.12em] text-ink', chromeText['2xs'])}>
            Quick syntax
          </h3>
          <span
            className={cn(
              'go-lesson-visual__pattern-count ml-auto rounded-full border border-edge bg-panel2 px-1.5 py-px font-mono text-ink3',
              chromeText['2xs'],
            )}
          >
            {syntaxRows.length}
          </span>
        </div>

        <div className="go-lesson-visual__syntax-grid" role="list">
          {syntaxRows.map((row, index) => {
            const syntax = plainInline(row[0] ?? '');
            const meaning = plainInline(row.slice(1).join(' — '));
            return (
              <article
                key={`${syntax}-${index}`}
                className="go-lesson-visual__syntax-card"
                aria-label={`Syntax pattern ${index + 1}`}
                role="listitem"
              >
                <span className="go-lesson-visual__syntax-gutter" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="go-lesson-visual__syntax-body min-w-0">
                  <code className="go-lesson-visual__syntax-code">{syntax}</code>
                  {meaning ? <p className="go-lesson-visual__syntax-meaning">{meaning}</p> : null}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
