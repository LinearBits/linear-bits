import { MarkerType, type Edge, type Node } from '@xyflow/react';

export type CanvasTone = 'idle' | 'active' | 'good' | 'warn' | 'muted';
export type CanvasAxis = 'LR' | 'TB';

export interface AlgorithmCanvasMeta {
  id: string;
  title: string;
  category?: string;
  tags?: readonly string[];
  pattern?: string;
  visual?: string;
  time?: string;
  space?: string;
}

export interface AlgorithmNodeData extends Record<string, unknown> {
  eyebrow: string;
  label: string;
  value: string;
  details: string[];
  pointers: string[];
  tone: CanvasTone;
  axis: CanvasAxis;
  index?: number;
  variant?: 'board-dark' | 'board-light' | 'bar' | 'interval';
}

export type AlgorithmNode = Node<AlgorithmNodeData, 'algorithm-node'>;

export interface AlgorithmScene {
  nodes: AlgorithmNode[];
  edges: Edge[];
  signature: string;
  layout:
    | 'concept'
    | 'geometry'
    | 'graph'
    | 'grid'
    | 'list'
    | 'recursion'
    | 'sequence'
    | 'state'
    | 'timeline'
    | 'tree';
}

export type UnknownRecord = Record<string, unknown>;
export type Primitive = string | number | boolean | null;

const PRIMARY_KEYS = [
  'nums',
  'values',
  'array',
  'arr',
  'tree',
  'list',
  'items',
  'heights',
  'prices',
  'chars',
  'words',
  's',
  'text',
  'word',
  'source',
  'target',
  'pattern',
  'window',
  'order',
  'path',
  'queue',
  'stack',
  'tasks',
  'heap',
  'dp',
  'res',
  'result',
] as const;

const POINTER_KEYS = new Set([
  'i',
  'j',
  'k',
  'l',
  'r',
  'lo',
  'hi',
  'low',
  'high',
  'mid',
  'left',
  'right',
  'slow',
  'fast',
  'current',
  'index',
  'start',
  'end',
  'head',
  'tail',
  'pivot',
  'minIdx',
  'maxIdx',
  'pa',
  'pb',
  'read',
  'write',
]);

const EDGE_MARKER = {
  type: MarkerType.ArrowClosed,
  width: 10,
  height: 10,
  color: 'color-mix(in srgb, var(--edge) 76%, var(--text-2) 24%)',
} as const;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isPrimitive(value: unknown): value is Primitive {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

export function isPrimitiveArray(value: unknown): value is Primitive[] {
  return Array.isArray(value) && value.length > 0 && value.every(isPrimitive);
}

export function compactLane(value: unknown): Primitive[] | null {
  if (isPrimitiveArray(value)) return value;
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(
      (item) => Array.isArray(item) && item.length > 0 && item.length <= 4 && item.every(isPrimitive),
    )
  ) {
    return value.map((item) => formatValue(item, 18));
  }
  return null;
}

export function formatValue(value: unknown, limit = 34): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') {
    return value.length > limit ? `${value.slice(0, limit - 1)}…` : value;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—';
  if (Array.isArray(value)) {
    const text = `[${value
      .slice(0, 8)
      .map((item) => formatValue(item, 10))
      .join(', ')}${value.length > 8 ? ', …' : ''}]`;
    return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
  }
  if (isRecord(value)) {
    const text = Object.entries(value)
      .slice(0, 4)
      .map(([key, item]) => `${key}:${formatValue(item, 12)}`)
      .join(' · ');
    return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
  }
  return String(value);
}

export function scalarEntries(state: UnknownRecord): [string, Primitive][] {
  return Object.entries(state)
    .filter((entry): entry is [string, Primitive] => isPrimitive(entry[1]))
    .filter(([key]) => key !== 'done')
    .slice(0, 8);
}

export function node(
  id: string,
  position: { x: number; y: number },
  data: Partial<AlgorithmNodeData> & Pick<AlgorithmNodeData, 'eyebrow' | 'label' | 'value'>,
  size: { width: number; height: number } = { width: 112, height: 64 },
): AlgorithmNode {
  return {
    id,
    type: 'algorithm-node',
    position,
    width: size.width,
    height: size.height,
    draggable: true,
    selectable: true,
    focusable: true,
    ariaLabel: `${data.eyebrow} ${data.label} ${data.value}`,
    data: {
      details: [],
      pointers: [],
      tone: 'idle',
      axis: 'LR',
      ...data,
    },
  };
}

const ACTIVE_EDGE_MARKER = {
  ...EDGE_MARKER,
  color: 'color-mix(in srgb, var(--accent) 76%, var(--good))',
} as const;

export function edge(
  id: string,
  source: string,
  target: string,
  active = false,
  axis: CanvasAxis = 'LR',
): Edge {
  return {
    id,
    source,
    target,
    type: 'default',
    animated: active,
    selectable: false,
    focusable: false,
    sourceHandle: axis === 'LR' ? 'source-right' : 'source-bottom',
    targetHandle: axis === 'LR' ? 'target-left' : 'target-top',
    markerEnd: active ? ACTIVE_EDGE_MARKER : EDGE_MARKER,
    className: active ? 'algorithm-canvas-edge is-active' : 'algorithm-canvas-edge',
  };
}

export function finish(
  layout: AlgorithmScene['layout'],
  nodes: AlgorithmNode[],
  edges: Edge[],
): AlgorithmScene {
  return {
    layout,
    nodes,
    edges,
    signature: `${layout}:${nodes.map((item) => item.id).join('|')}`,
  };
}

// Scene derivation runs per frame; meta objects are stable per view.
const semanticTextCache = new WeakMap<AlgorithmCanvasMeta, string>();

export function semanticText(meta: AlgorithmCanvasMeta): string {
  const cached = semanticTextCache.get(meta);
  if (cached !== undefined) return cached;
  const text = [
    meta.id,
    meta.title,
    meta.category,
    meta.pattern,
    meta.visual,
    ...(meta.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
  semanticTextCache.set(meta, text);
  return text;
}

export function semanticMatch(meta: AlgorithmCanvasMeta, terms: readonly string[]): boolean {
  const text = semanticText(meta);
  return terms.some((term) => text.includes(term));
}


export function coordinate(value: unknown): [number, number] | null {
  if (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number'
  ) {
    return [value[0], value[1]];
  }
  if (!isRecord(value)) return null;
  const x = value.x ?? value.col ?? value.c;
  const y = value.y ?? value.row ?? value.r;
  return typeof x === 'number' && typeof y === 'number' ? [x, y] : null;
}

export function coordinateSet(value: unknown): Set<string> {
  const out = new Set<string>();
  if (!Array.isArray(value)) return out;
  value.forEach((item) => {
    const cell = coordinate(item);
    if (cell) out.add(`${cell[0]}:${cell[1]}`);
  });
  return out;
}


export function primarySequence(state: UnknownRecord): { key: string; values: Primitive[] } | null {
  for (const key of PRIMARY_KEYS) {
    const value = state[key];
    if (isPrimitiveArray(value)) return { key, values: value.slice(0, 32) };
    if (typeof value === 'string' && value.length > 0 && value.length <= 32) {
      return { key, values: [...value] };
    }
  }
  const fallback = Object.entries(state).find(([, value]) => isPrimitiveArray(value));
  return fallback ? { key: fallback[0], values: (fallback[1] as Primitive[]).slice(0, 32) } : null;
}

/** Bounds keys double as product temps in DP scans — only treat them as
 *  indices when there is no scan cursor (`i` / `current` / …). */
const BOUND_POINTER_KEYS = new Set(['hi', 'lo', 'high', 'low']);
const SCAN_POINTER_KEYS = new Set(['i', 'j', 'k', 'current', 'index']);

export function pointerMap(state: UnknownRecord, length: number): Map<number, string[]> {
  const map = new Map<number, string[]>();
  const hasScan = Object.entries(state).some(
    ([key, value]) => SCAN_POINTER_KEYS.has(key) && typeof value === 'number' && Number.isInteger(value),
  );
  for (const [key, value] of Object.entries(state)) {
    if (!POINTER_KEYS.has(key) || typeof value !== 'number' || !Number.isInteger(value)) continue;
    if (value < 0 || value >= length) continue;
    if (hasScan && BOUND_POINTER_KEYS.has(key)) continue;
    const labels = map.get(value) ?? [];
    labels.push(key);
    map.set(value, labels);
  }
  return map;
}

export function indexSet(state: UnknownRecord, keys: readonly string[]): Set<number> {
  const out = new Set<number>();
  for (const key of keys) {
    const value = state[key];
    if (!Array.isArray(value)) continue;
    value.forEach((item, index) => {
      if (typeof item === 'number' && Number.isInteger(item)) out.add(item);
      if (typeof item === 'boolean' && item) out.add(index);
    });
  }
  return out;
}

export function sequenceTone(
  index: number,
  value: Primitive,
  pointers: Map<number, string[]>,
  emphasis: Set<number>,
  settled: Set<number>,
  muted: Set<number>,
  scanIndex: number | null,
  opts: { bestUpdated?: boolean; swapMove?: boolean } = {},
): CanvasTone {
  if (pointers.has(index)) {
    if (opts.bestUpdated) return 'good';
    if (opts.swapMove) return 'warn';
    return 'active';
  }
  if (emphasis.has(index)) return 'warn';
  if (settled.has(index)) return 'good';
  if (muted.has(index)) return 'muted';
  if (scanIndex !== null && index < scanIndex) return 'muted';
  if (typeof value === 'number' && value < 0) return 'warn';
  return 'idle';
}

/** Prefer the cell the algorithm is currently on over the trailing layout node. */
function stateEdgeSource(nodes: readonly AlgorithmNode[]): AlgorithmNode | undefined {
  if (nodes.length === 0) return undefined;
  const preferredKeys = ['i', 'current', 'index', 'left', 'right', 'j', 'k'];
  const withPointers = nodes.filter((item) => (item.data.pointers?.length ?? 0) > 0);
  if (withPointers.length > 0) {
    const preferred = withPointers.find((item) =>
      preferredKeys.some((key) => item.data.pointers.includes(key)),
    );
    return preferred ?? withPointers[0];
  }
  return nodes.find((item) => item.data.tone === 'active') ?? nodes[nodes.length - 1];
}

export function appendStateNode(
  scene: AlgorithmScene,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene {
  const entries = scalarEntries(state);
  if (entries.length === 0) return scene;
  const maxX = scene.nodes.reduce(
    (value, item) => Math.max(value, item.position.x + (item.width ?? 86)),
    0,
  );
  const summary = node(
    'live-state',
    { x: maxX + 54, y: 36 },
    {
      eyebrow: 'live state',
      label: moveType.toLowerCase().replace(/_/g, ' '),
      value: entries
        .slice(0, 2)
        .map(([key, value]) => `${key}=${formatValue(value, 12)}`)
        .join(' · '),
      details: entries.slice(2, 7).map(([key, value]) => `${key}  ${formatValue(value, 18)}`),
      // Keep the summary calm — only the current cell should wear `active`.
      tone: state.done === true ? 'good' : 'idle',
      axis: 'LR',
    },
    { width: 178, height: Math.max(92, 60 + Math.max(0, entries.length - 2) * 15) },
  );
  const source = stateEdgeSource(scene.nodes);
  return finish(
    scene.layout,
    [...scene.nodes, summary],
    source ? [...scene.edges, edge('state-edge', source.id, summary.id, true)] : scene.edges,
  );
}

