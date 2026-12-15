import { MarkerType, type Edge } from '@xyflow/react';
import type {
  AlgorithmCanvasMeta,
  AlgorithmNode,
  AlgorithmNodeData,
  AlgorithmScene,
  CanvasAxis,
  CanvasTone,
} from './model';

type UnknownRecord = Record<string, unknown>;

interface NodeOptions {
  eyebrow?: string;
  details?: string[];
  pointers?: string[];
  tone?: CanvasTone;
  axis?: CanvasAxis;
  index?: number;
  width?: number;
  height?: number;
  variant?: AlgorithmNodeData['variant'];
}

const EDGE_MARKER = {
  type: MarkerType.ArrowClosed,
  width: 10,
  height: 10,
  color: 'color-mix(in srgb, var(--edge) 76%, var(--text-2) 24%)',
} as const;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asNumbers(value: unknown): number[] {
  return asArray(value).filter((item): item is number => typeof item === 'number');
}

function pair(value: unknown): [number, number] | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  return typeof value[0] === 'number' && typeof value[1] === 'number' ? [value[0], value[1]] : null;
}

function pairs(value: unknown): [number, number][] {
  return asArray(value)
    .map(pair)
    .filter((item): item is [number, number] => item !== null);
}

function format(value: unknown, limit = 30): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (Array.isArray(value)) {
    const text = value.map((item) => format(item, 10)).join(' · ');
    return text.length > limit ? `${text.slice(0, limit - 1)}…` : text || '∅';
  }
  const text = String(value);
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function makeNode(
  id: string,
  x: number,
  y: number,
  label: string,
  value: string,
  options: NodeOptions = {},
): AlgorithmNode {
  const data: AlgorithmNodeData = {
    eyebrow: options.eyebrow ?? 'state',
    label,
    value,
    details: options.details ?? [],
    pointers: options.pointers ?? [],
    tone: options.tone ?? 'idle',
    axis: options.axis ?? 'LR',
    ...(options.index === undefined ? {} : { index: options.index }),
    ...(options.variant === undefined ? {} : { variant: options.variant }),
  };
  return {
    id,
    type: 'algorithm-node',
    position: { x, y },
    width: options.width ?? 74,
    height: options.height ?? 64,
    draggable: true,
    selectable: true,
    focusable: true,
    ariaLabel: `${data.eyebrow} ${label} ${value}`,
    data,
  };
}

function makeEdge(
  id: string,
  source: string,
  target: string,
  options: { active?: boolean; emphasized?: boolean; axis?: CanvasAxis } = {},
): Edge {
  const axis = options.axis ?? 'LR';
  return {
    id,
    source,
    target,
    type: 'default',
    animated: options.active ?? false,
    selectable: false,
    focusable: false,
    sourceHandle: axis === 'LR' ? 'source-right' : 'source-bottom',
    targetHandle: axis === 'LR' ? 'target-left' : 'target-top',
    markerEnd: EDGE_MARKER,
    className:
      options.active || options.emphasized
        ? 'algorithm-canvas-edge is-active'
        : 'algorithm-canvas-edge',
  };
}

function finish(
  id: string,
  layout: AlgorithmScene['layout'],
  nodes: AlgorithmNode[],
  edges: Edge[],
): AlgorithmScene {
  return {
    nodes,
    edges,
    layout,
    signature: `${id}:${layout}:${nodes.map((item) => item.id).join('|')}`,
  };
}

function hasIndex(value: unknown, index: number): boolean {
  if (typeof value === 'number') return value === index;
  return Array.isArray(value) && value.some((item) => item === index);
}

function pointerLabels(state: UnknownRecord, index: number, keys: readonly string[]): string[] {
  return keys.filter((key) => state[key] === index);
}

function strip(
  prefix: string,
  values: unknown[],
  options: {
    y?: number;
    x?: number;
    gap?: number;
    width?: number;
    axis?: CanvasAxis;
    pointers?: (index: number) => string[];
    tone?: (index: number) => CanvasTone;
    eyebrow?: (index: number) => string;
    value?: (index: number) => string;
    connect?: boolean;
    activeEdge?: (index: number) => boolean;
  } = {},
): { nodes: AlgorithmNode[]; edges: Edge[] } {
  const x = options.x ?? 20;
  const y = options.y ?? 118;
  const gap = options.gap ?? 66;
  const width = options.width ?? 58;
  const axis = options.axis ?? 'LR';
  const nodes = values.map((item, index) =>
    makeNode(
      `${prefix}-${index}`,
      x + index * gap,
      y,
      format(item, 12),
      options.value?.(index) ?? `index ${index}`,
      {
        eyebrow: options.eyebrow?.(index) ?? `${prefix}[${index}]`,
        pointers: options.pointers?.(index) ?? [],
        tone: options.tone?.(index) ?? 'idle',
        axis,
        index,
        width,
        height: 62,
      },
    ),
  );
  const edges =
    options.connect === false
      ? []
      : nodes.slice(0, -1).map((item, index) =>
          makeEdge(`${prefix}-edge-${index}`, item.id, nodes[index + 1]!.id, {
            active: options.activeEdge?.(index) ?? false,
            axis,
          }),
        );
  return { nodes, edges };
}

function unionFindScene(state: UnknownRecord): AlgorithmScene {
  const adjacency = asArray(state.adj).map(asNumbers);
  const parent = asNumbers(state.parent);
  const positions = asArray(state.pos).map(pair);
  const weights = asArray(state.w).map(asNumbers);
  const current = pair(state.currentEdge);
  const accepted = pairs(state.mst);
  const count = Math.max(adjacency.length, parent.length, positions.length);
  const validPositions = positions.filter((item): item is [number, number] => item !== null);
  const xs = validPositions.map((item) => item[0]);
  const ys = validPositions.map((item) => item[1]);
  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 1;
  const minY = ys.length ? Math.min(...ys) : 0;
  const maxY = ys.length ? Math.max(...ys) : 1;
  const rootOf = (index: number) => {
    let root = index;
    for (let guard = 0; guard < parent.length; guard++) {
      const next = parent[root];
      if (next === undefined || next === root) break;
      root = next;
    }
    return root;
  };
  const status = asString(state.status);
  const nodes = Array.from({ length: count }, (_, index) => {
    const raw = positions[index] ?? null;
    const px = raw ? 24 + ((raw[0] - minX) / Math.max(1, maxX - minX)) * 330 : 40 + index * 64;
    const py = raw ? 24 + ((raw[1] - minY) / Math.max(1, maxY - minY)) * 230 : 110;
    const onCurrent = current?.includes(index) ?? false;
    const weight = current && onCurrent ? weights[current[0]]?.[current[1]] : undefined;
    return makeNode(`uf-${index}`, px, py, String(index), `set ${rootOf(index)}`, {
      eyebrow: 'vertex',
      details: weight === undefined ? [] : [`edge weight ${weight}`],
      pointers: onCurrent ? ['edge'] : [],
      tone: onCurrent ? (status === 'reject' ? 'warn' : 'active') : 'idle',
      index,
      width: 66,
      height: 62,
    });
  });
  const acceptedKeys = new Set(accepted.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`)));
  const seen = new Set<string>();
  const edges: Edge[] = [];
  adjacency.forEach((neighbors, source) => {
    neighbors.forEach((target) => {
      if (target < 0 || target >= count) return;
      const key = source < target ? `${source}-${target}` : `${target}-${source}`;
      if (seen.has(key)) return;
      seen.add(key);
      const active = current !== null && current.includes(source) && current.includes(target);
      edges.push(
        makeEdge(`uf-edge-${key}`, `uf-${source}`, `uf-${target}`, {
          active,
          emphasized: acceptedKeys.has(key),
        }),
      );
    });
  });
  const components = new Map<number, number[]>();
  Array.from({ length: count }, (_, index) => index).forEach((index) => {
    const root = rootOf(index);
    components.set(root, [...(components.get(root) ?? []), index]);
  });
  [...components.entries()].forEach(([root, members], index) => {
    const id = `uf-set-${root}`;
    nodes.push(
      makeNode(
        id,
        440 + (index % 2) * 140,
        28 + Math.floor(index / 2) * 94,
        `root ${root}`,
        members.join(' · '),
        {
          eyebrow: 'component',
          pointers: current?.some((item) => members.includes(item)) ? ['active set'] : [],
          tone: current?.some((item) => members.includes(item)) ? 'active' : 'good',
          width: 122,
          height: 72,
        },
      ),
    );
    if (current) {
      current
        .filter((item) => members.includes(item))
        .forEach((item) => {
          edges.push(makeEdge(`uf-set-link-${item}`, `uf-${item}`, id, { active: true }));
        });
    }
  });
  nodes.push(
    makeNode(
      'uf-result',
      440,
      300,
      `${asNumber(state.mstWeight)} total`,
      `${accepted.length} MST edges`,
      {
        eyebrow: 'kruskal',
        details: [`${asNumber(state.edgeIdx) + 1} considered`, status || 'init'],
        tone: status === 'done' ? 'good' : status === 'reject' ? 'warn' : 'active',
        width: 262,
        height: 78,
      },
    ),
  );
  return finish('union-find', 'graph', nodes, edges);
}

function treeTraversalScene(state: UnknownRecord): AlgorithmScene {
  const tree = asArray(state.tree);
  const active = asNullableNumber(state.active);
  const visited = new Set(asNumbers(state.visited));
  const frontier = new Set(asNumbers(state.frontier));
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  tree.forEach((value, index) => {
    if (value === null || value === undefined) return;
    const depth = Math.floor(Math.log2(index + 1));
    const first = 2 ** depth - 1;
    const slot = index - first;
    const slots = 2 ** depth;
    const x = 18 + ((slot + 0.5) / slots) * 500;
    const y = 20 + depth * 86;
    nodes.push(
      makeNode(`tree-${index}`, x, y, format(value, 12), `depth ${depth}`, {
        eyebrow: 'tree node',
        pointers: active === index ? ['active'] : frontier.has(index) ? ['frontier'] : [],
        tone:
          active === index
            ? 'active'
            : visited.has(index)
              ? 'good'
              : frontier.has(index)
                ? 'warn'
                : 'idle',
        axis: 'TB',
        index,
        width: 68,
        height: 60,
      }),
    );
    if (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (tree[parent] !== null && tree[parent] !== undefined) {
        edges.push(
          makeEdge(`tree-edge-${parent}-${index}`, `tree-${parent}`, `tree-${index}`, {
            active: active === index || active === parent,
            emphasized: visited.has(index),
            axis: 'TB',
          }),
        );
      }
    }
  });
  nodes.push(
    makeNode('tree-frontier', 575, 52, asString(state.order, 'traversal'), format(state.frontier), {
      eyebrow: asString(state.order) === 'levelorder' ? 'queue' : 'call stack',
      details: [`${frontier.size} waiting`],
      tone: frontier.size ? 'active' : 'muted',
      width: 150,
      height: 86,
    }),
    makeNode('tree-output', 575, 184, 'visit order', format(state.output), {
      eyebrow: 'output',
      details: [`${asNumbers(state.output).length} visited`],
      tone: asNumbers(state.output).length ? 'good' : 'idle',
      width: 150,
      height: 86,
    }),
  );
  if (active !== null && tree[active] !== null && tree[active] !== undefined) {
    edges.push(makeEdge('tree-frontier-link', `tree-${active}`, 'tree-frontier', { active: true }));
    if (visited.has(active)) {
      edges.push(
        makeEdge('tree-output-link', `tree-${active}`, 'tree-output', { emphasized: true }),
      );
    }
  }
  return finish('tree-traversals', 'tree', nodes, edges);
}

function trieScene(state: UnknownRecord): AlgorithmScene {
  const rawNodes = asArray(state.nodes).filter(isRecord);
  const layers = new Map<number, number[]>();
  const slots = new Map<number, number>();
  const depths = new Map<number, number>([[0, 0]]);
  const queue = [0];
  for (let head = 0; head < queue.length; head += 1) {
    const index = queue[head]!;
    const depth = depths.get(index) ?? 0;
    let layer = layers.get(depth);
    if (!layer) layers.set(depth, (layer = []));
    slots.set(index, layer.length);
    layer.push(index);
    asNumbers(rawNodes[index]?.children).forEach((child) => {
      if (!depths.has(child)) {
        depths.set(child, depth + 1);
        queue.push(child);
      }
    });
  }
  const active = asNullableNumber(state.active);
  const highlight = asNullableNumber(state.highlight);
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  rawNodes.forEach((raw, index) => {
    const depth = depths.get(index) ?? 0;
    const layer = layers.get(depth) ?? [index];
    const slot = slots.get(index) ?? 0;
    const x = 18 + ((slot + 0.5) / layer.length) * 510;
    const y = 18 + depth * 76;
    const end = asBoolean(raw.isEnd);
    nodes.push(
      makeNode(
        `trie-${index}`,
        x,
        y,
        index === 0 ? 'root' : asString(raw.label, '?'),
        end ? 'word end' : 'prefix',
        {
          eyebrow: `depth ${depth}`,
          pointers: active === index ? ['active'] : highlight === index ? ['path'] : [],
          tone: active === index ? 'active' : highlight === index ? 'warn' : end ? 'good' : 'idle',
          axis: 'TB',
          index,
          width: 66,
          height: 58,
        },
      ),
    );
    asNumbers(raw.children).forEach((child) => {
      edges.push(
        makeEdge(`trie-edge-${index}-${child}`, `trie-${index}`, `trie-${child}`, {
          active: active === child || highlight === child,
          axis: 'TB',
        }),
      );
    });
  });
  nodes.push(
    makeNode('trie-word', 575, 112, asString(state.word) || '—', asString(state.phase, 'insert'), {
      eyebrow: 'word cursor',
      details: [asString(state.result) || 'walking prefix'],
      pointers: active === null ? [] : [`node ${active}`],
      tone: asString(state.result) ? (asBoolean(state.pathOk) ? 'good' : 'warn') : 'active',
      width: 150,
      height: 92,
    }),
  );
  if (active !== null && rawNodes[active]) {
    edges.push(makeEdge('trie-word-link', `trie-${active}`, 'trie-word', { active: true }));
  }
  return finish('trie', 'tree', nodes, edges);
}

function binarySearchScene(state: UnknownRecord, recursive: boolean): AlgorithmScene {
  const values = asArray(state.values);
  const lo = asNumber(state.lo);
  const hi = asNumber(state.hi, -1);
  const mid = asNullableNumber(state.mid);
  const found = asNullableNumber(state.found);
  const dead = asArray(state.dead);
  const row = strip('search', values, {
    y: recursive ? 164 : 122,
    pointers: (index) => pointerLabels(state, index, ['lo', 'mid', 'hi']),
    tone: (index) => {
      if (found === index) return 'good';
      if (mid === index) return 'active';
      if (dead[index] === true || index < lo || index > hi) return 'muted';
      return 'idle';
    },
    activeEdge: (index) => mid === index || mid === index + 1,
  });
  const x = 24 + values.length * 66;
  row.nodes.push(
    makeNode(
      'search-decision',
      x,
      recursive ? 164 : 108,
      `target ${format(state.target)}`,
      mid === null ? 'choose middle' : `mid = ${format(values[mid])}`,
      {
        eyebrow: 'comparison',
        details: [`range [${lo}, ${hi}]`, found === null ? 'not found yet' : `found @ ${found}`],
        tone: found !== null ? 'good' : asBoolean(state.done) ? 'warn' : 'active',
        width: 148,
        height: 92,
      },
    ),
  );
  if (mid !== null && values[mid] !== undefined) {
    row.edges.push(
      makeEdge('search-decision-edge', `search-${mid}`, 'search-decision', { active: true }),
    );
  }
  if (recursive) {
    const depth = Math.max(0, asNumber(state.depth));
    for (let index = 0; index <= depth; index++) {
      const active = index === depth;
      row.nodes.push(
        makeNode(
          `search-frame-${index}`,
          30 + index * 106,
          20 + index * 18,
          `call ${index}`,
          active ? `[${lo}, ${hi}]` : 'caller',
          {
            eyebrow: 'recursion',
            pointers: active ? ['active'] : [],
            tone: active ? 'active' : 'muted',
            width: 94,
            height: 58,
          },
        ),
      );
      if (index > 0) {
        row.edges.push(
          makeEdge(
            `search-frame-edge-${index}`,
            `search-frame-${index - 1}`,
            `search-frame-${index}`,
            { active, axis: 'LR' },
          ),
        );
      }
    }
  }
  return finish(
    recursive ? 'binary-search-recursive' : 'binary-search',
    'sequence',
    row.nodes,
    row.edges,
  );
}

function twoSumScene(state: UnknownRecord): AlgorithmScene {
  const values = asArray(state.values);
  const left = asNumber(state.left);
  const right = asNumber(state.right, values.length - 1);
  const found = pair(state.found);
  const row = strip('pair', values, {
    y: 130,
    pointers: (index) => {
      if (found?.includes(index)) return index === found[0] ? ['L', 'match'] : ['R', 'match'];
      return pointerLabels(state, index, ['left', 'right']);
    },
    tone: (index) => {
      if (found?.includes(index)) return 'good';
      if (index === left || index === right) return 'active';
      if (index < left || index > right) return 'muted';
      return 'idle';
    },
  });
  if (values[left] !== undefined && values[right] !== undefined) {
    row.edges.push(
      makeEdge('pair-span', `pair-${left}`, `pair-${right}`, {
        active: found === null,
        emphasized: found !== null,
      }),
    );
  }
  row.nodes.push(
    makeNode(
      'pair-sum',
      24 + values.length * 66,
      118,
      format(state.sum),
      `target ${format(state.target)}`,
      {
        eyebrow: 'live sum',
        details: [found ? `pair ${found[0]} · ${found[1]}` : 'move one pointer'],
        tone: found ? 'good' : asBoolean(state.done) ? 'warn' : 'active',
        width: 140,
        height: 88,
      },
    ),
  );
  return finish('two-sum-sorted', 'sequence', row.nodes, row.edges);
}

function maxWindowScene(state: UnknownRecord): AlgorithmScene {
  const values = asArray(state.values);
  const left = asNumber(state.left);
  const right = asNumber(state.right, -1);
  const bestStart = asNumber(state.bestStart);
  const k = asNumber(state.k, Math.max(0, right - left + 1));
  const done = asBoolean(state.done);
  const row = strip('window', values, {
    y: 130,
    pointers: (index) => pointerLabels(state, index, ['left', 'right']),
    tone: (index) => {
      if (done && index >= bestStart && index < bestStart + k) return 'good';
      if (index === left || index === right) return 'active';
      if (index > left && index < right) return 'warn';
      return 'idle';
    },
    activeEdge: (index) => index >= left && index < right,
  });
  row.nodes.push(
    makeNode(
      'window-state',
      24 + values.length * 66,
      112,
      `sum ${format(state.sum)}`,
      `best ${format(state.best)}`,
      {
        eyebrow: `${k}-cell window`,
        details: [`[${left}, ${right}]`, `best starts ${bestStart}`],
        tone: done ? 'good' : 'active',
        width: 150,
        height: 96,
      },
    ),
  );
  return finish('max-subarray-sum-k', 'sequence', row.nodes, row.edges);
}

function longestSubstringScene(state: UnknownRecord, moveType: string): AlgorithmScene {
  const chars = asArray(state.chars);
  const left = asNumber(state.left);
  const right = asNumber(state.right, -1);
  const bestLeft = asNumber(state.bestLeft);
  const bestRight = asNumber(state.bestRight, -1);
  const done = asBoolean(state.done);
  const conflict = /duplicate|shrink|repeat/i.test(moveType);
  const row = strip('char', chars, {
    y: 130,
    pointers: (index) => pointerLabels(state, index, ['left', 'right']),
    tone: (index) => {
      if (done && index >= bestLeft && index <= bestRight) return 'good';
      if (index === right) return conflict ? 'warn' : 'active';
      if (index === left) return 'active';
      if (index > left && index < right) return 'warn';
      return 'muted';
    },
    activeEdge: (index) => index >= left && index < right,
  });
  const membership = [...new Set(asString(state.inWindow).split(''))];
  row.nodes.push(
    makeNode(
      'char-set',
      24 + chars.length * 66,
      102,
      membership.join(' · ') || '∅',
      `best ${format(state.best)}`,
      {
        eyebrow: 'window set',
        details: [`“${asString(state.inWindow)}”`, `[${left}, ${right}]`],
        tone: conflict ? 'warn' : done ? 'good' : 'active',
        width: 148,
        height: 104,
      },
    ),
  );
  if (right >= 0 && chars[right] !== undefined) {
    row.edges.push(makeEdge('char-set-edge', `char-${right}`, 'char-set', { active: true }));
  }
  return finish('longest-substring', 'sequence', row.nodes, row.edges);
}

function linkedListScene(state: UnknownRecord, cycle: boolean): AlgorithmScene {
  const values = asArray(state.values);
  const next = asArray(state.next);
  const pointers = cycle ? ['slow', 'fast'] : ['prev', 'curr', 'nextPtr', 'head'];
  const nodes = values.map((value, index) =>
    makeNode(
      `list-${index}`,
      26 + index * 92,
      cycle ? 132 : 126,
      format(value, 12),
      `node ${index}`,
      {
        eyebrow: 'list node',
        pointers: pointerLabels(state, index, pointers),
        tone:
          cycle && state.slow === index && state.fast === index
            ? 'good'
            : pointers.some((key) => state[key] === index)
              ? 'active'
              : 'idle',
        index,
        width: 76,
        height: 68,
      },
    ),
  );
  nodes.push(
    makeNode('list-null', 28 + values.length * 92, cycle ? 132 : 126, 'null', 'terminator', {
      eyebrow: 'pointer',
      tone: 'muted',
      width: 70,
      height: 62,
    }),
  );
  const edges: Edge[] = [];
  next.forEach((target, index) => {
    const targetId =
      typeof target === 'number' && values[target] !== undefined ? `list-${target}` : 'list-null';
    const active = pointers.some((key) => state[key] === index || state[key] === target);
    edges.push(makeEdge(`list-edge-${index}`, `list-${index}`, targetId, { active }));
  });
  nodes.push(
    makeNode(
      'list-state',
      236,
      cycle ? 270 : 264,
      cycle ? `step ${format(state.step)}` : 'flip next',
      cycle ? format(state.hasCycle ?? 'searching') : `head ${format(state.head)}`,
      {
        eyebrow: cycle ? 'tortoise · hare' : 'pointer state',
        details: cycle
          ? [`slow ${format(state.slow)}`, `fast ${format(state.fast)}`]
          : [
              `prev ${format(state.prev)}`,
              `curr ${format(state.curr)}`,
              `next ${format(state.nextPtr)}`,
            ],
        tone: cycle
          ? asBoolean(state.met) || state.hasCycle === true
            ? 'good'
            : 'active'
          : asBoolean(state.done)
            ? 'good'
            : 'active',
        width: 210,
        height: 92,
      },
    ),
  );
  return finish(cycle ? 'linked-list-cycle' : 'reverse-linked-list', 'graph', nodes, edges);
}

function sortScene(id: string, state: UnknownRecord, moveType: string): AlgorithmScene {
  const values = asArray(state.values);
  const sorted = asArray(state.sorted);
  const sortedFrom = asNumber(state.sortedFrom, values.length);
  const sortedUpto = asNumber(state.sortedUpto);
  const compare = state.compare;
  const swap = pair(state.swap);
  const minIdx = asNullableNumber(state.minIdx);
  const keyIdx = asNullableNumber(state.keyIdx);
  const pivotIdx = asNullableNumber(state.pivotIdx);
  const lo = asNullableNumber(state.lo);
  const hi = asNullableNumber(state.hi);
  const numeric = values.filter((item): item is number => typeof item === 'number');
  const min = numeric.length ? Math.min(...numeric) : 0;
  const max = numeric.length ? Math.max(...numeric) : 1;
  const pointers = (index: number) => {
    const out: string[] = [];
    if (hasIndex(compare, index)) out.push('compare');
    if (swap?.includes(index)) out.push('swap');
    if (minIdx === index) out.push('min');
    if (keyIdx === index) out.push('key');
    if (pivotIdx === index) out.push('pivot');
    if (state.i === index) out.push('i');
    if (state.j === index) out.push('j');
    return out;
  };
  const tone = (index: number): CanvasTone => {
    const settled =
      (id === 'bubble-sort' && index >= sortedFrom) ||
      ((id === 'selection-sort' || id === 'insertion-sort') && index < sortedUpto) ||
      (id === 'quick-sort' && sorted[index] === true);
    if (settled) return 'good';
    if (swap?.includes(index) || state.i === index) return 'active';
    if (hasIndex(compare, index) || state.j === index) return 'warn';
    if (minIdx === index || keyIdx === index || pivotIdx === index) return 'active';
    if (id === 'quick-sort' && lo !== null && hi !== null && (index < lo || index > hi))
      return 'muted';
    return 'idle';
  };
  const row = strip('sort', values, {
    y: 126,
    pointers,
    tone,
    value: (index) => `index ${index}`,
    activeEdge: (index) =>
      hasIndex(compare, index) ||
      hasIndex(compare, index + 1) ||
      swap?.includes(index) === true ||
      swap?.includes(index + 1) === true,
  });
  row.nodes.forEach((item, index) => {
    const value = typeof values[index] === 'number' ? values[index] : min;
    item.position.y = 150 - ((value - min) / Math.max(1, max - min)) * 70;
  });
  if (swap) {
    row.edges.push(makeEdge('sort-swap', `sort-${swap[0]}`, `sort-${swap[1]}`, { active: true }));
  }
  const details =
    id === 'quick-sort'
      ? [`range ${format([lo, hi])}`, `pivot ${pivotIdx === null ? '—' : format(values[pivotIdx])}`]
      : id === 'insertion-sort'
        ? [`key ${format(state.key)}`, `${format(state.shifts)} shifts`]
        : id === 'selection-sort'
          ? [`minimum @ ${format(minIdx)}`, `${sortedUpto} fixed`]
          : [`${format(state.swaps)} swaps`, `sorted from ${sortedFrom}`];
  row.nodes.push(
    makeNode(
      'sort-state',
      26 + values.length * 66,
      112,
      moveType.toLowerCase().replace(/_/g, ' '),
      `${format(state.comparisons)} comparisons`,
      {
        eyebrow: id.replace(/-/g, ' '),
        details,
        tone: /done/i.test(moveType) ? 'good' : 'active',
        width: 164,
        height: 98,
      },
    ),
  );
  return finish(id, 'sequence', row.nodes, row.edges);
}

function mergeSortScene(state: UnknownRecord, moveType: string): AlgorithmScene {
  const values = asArray(state.values);
  const leftRun = pair(state.leftRun);
  const rightRun = pair(state.rightRun);
  const writeIdx = asNullableNumber(state.writeIdx);
  const compareA = asNullableNumber(state.compareA);
  const compareB = asNullableNumber(state.compareB);
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  const addRun = (
    run: [number, number] | null,
    prefix: string,
    y: number,
    compare: number | null,
  ) => {
    if (!run) return;
    for (let index = run[0]; index <= run[1] && index < values.length; index++) {
      nodes.push(
        makeNode(
          `${prefix}-${index}`,
          28 + (index - run[0]) * 68,
          y,
          format(values[index], 12),
          `index ${index}`,
          {
            eyebrow: prefix === 'left-run' ? 'left run' : 'right run',
            pointers: compare === index ? ['front'] : [],
            tone: compare === index ? 'active' : 'idle',
            index,
            width: 60,
            height: 60,
          },
        ),
      );
    }
  };
  addRun(leftRun, 'left-run', 24, compareA);
  addRun(rightRun, 'right-run', 112, compareB);
  const output = strip('merge-out', values, {
    y: 246,
    connect: false,
    tone: (index) => (writeIdx === index ? 'active' : leftRun || rightRun ? 'idle' : 'good'),
    pointers: (index) => (writeIdx === index ? ['write'] : []),
    eyebrow: (index) => `output[${index}]`,
  });
  nodes.push(...output.nodes);
  if (writeIdx !== null) {
    if (compareA !== null && leftRun && compareA >= leftRun[0] && compareA <= leftRun[1]) {
      edges.push(
        makeEdge('merge-left-write', `left-run-${compareA}`, `merge-out-${writeIdx}`, {
          active: true,
        }),
      );
    }
    if (compareB !== null && rightRun && compareB >= rightRun[0] && compareB <= rightRun[1]) {
      edges.push(
        makeEdge('merge-right-write', `right-run-${compareB}`, `merge-out-${writeIdx}`, {
          active: true,
        }),
      );
    }
  }
  nodes.push(
    makeNode(
      'merge-state',
      560,
      48,
      `${format(state.comparisons)} compares`,
      `${format(state.writes)} writes`,
      {
        eyebrow: 'merge cursor',
        details: [
          leftRun && rightRun ? `${leftRun.join('..')} + ${rightRun.join('..')}` : 'runs complete',
          `write ${format(writeIdx)}`,
        ],
        tone: /done/i.test(moveType) ? 'good' : 'active',
        width: 160,
        height: 96,
      },
    ),
  );
  return finish('merge-sort', 'sequence', nodes, edges);
}

function heapScene(state: UnknownRecord, sorting: boolean): AlgorithmScene {
  const values = asArray(sorting ? state.values : state.heap);
  const heapSize = Math.max(
    0,
    Math.min(values.length, asNumber(sorting ? state.heapSize : state.size, values.length)),
  );
  const active = asNullableNumber(state.active ?? state.parent);
  const compare = asNullableNumber(state.compareWith ?? state.child);
  const swap = pair(state.swap);
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  for (let index = 0; index < heapSize; index++) {
    const depth = Math.floor(Math.log2(index + 1));
    const first = 2 ** depth - 1;
    const slot = index - first;
    const slots = 2 ** depth;
    const x = 18 + ((slot + 0.5) / slots) * 500;
    const y = 16 + depth * 72;
    nodes.push(
      makeNode(`heap-${index}`, x, y, format(values[index], 12), `index ${index}`, {
        eyebrow: sorting ? 'max heap' : 'min heap',
        pointers:
          active === index
            ? ['parent']
            : compare === index
              ? ['child']
              : swap?.includes(index)
                ? ['swap']
                : [],
        tone:
          swap?.includes(index) || active === index
            ? 'active'
            : compare === index
              ? 'warn'
              : 'idle',
        axis: 'TB',
        index,
        width: 64,
        height: 56,
      }),
    );
    if (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      edges.push(
        makeEdge(`heap-edge-${parent}-${index}`, `heap-${parent}`, `heap-${index}`, {
          active:
            (active === parent && compare === index) ||
            (swap?.includes(parent) === true && swap.includes(index)),
          axis: 'TB',
        }),
      );
    }
  }
  const tape = strip('heap-array', values, {
    x: 18,
    y: 282,
    gap: 60,
    width: 52,
    axis: 'TB',
    connect: false,
    pointers: (index) => (active === index ? ['active'] : compare === index ? ['compare'] : []),
    tone: (index) => {
      if (sorting && index >= heapSize) return 'good';
      if (swap?.includes(index) || active === index) return 'active';
      if (compare === index) return 'warn';
      return 'idle';
    },
    eyebrow: (index) => `array[${index}]`,
  });
  nodes.push(...tape.nodes);
  const linked = new Set(
    [active, compare, ...(swap ?? [])].filter((item): item is number => item !== null),
  );
  linked.forEach((index) => {
    if (index >= 0 && index < heapSize && values[index] !== undefined) {
      edges.push(
        makeEdge(`heap-sync-${index}`, `heap-${index}`, `heap-array-${index}`, {
          emphasized: true,
          axis: 'TB',
        }),
      );
    }
  });
  nodes.push(
    makeNode(
      'heap-state',
      560,
      86,
      sorting ? asString(state.phase, 'heap sort') : asString(state.op, 'heap operation'),
      `${heapSize} in heap`,
      {
        eyebrow: sorting ? 'heap sort' : 'priority queue',
        details: sorting
          ? [`${format(state.comparisons)} compares`, `${format(state.swaps)} swaps`]
          : [`root ${format(values[0])}`, `size ${format(state.size)}`],
        tone:
          (sorting && asString(state.phase) === 'done') ||
          (!sorting && asString(state.op) === 'done')
            ? 'good'
            : 'active',
        width: 154,
        height: 94,
      },
    ),
  );
  return finish(sorting ? 'heap-sort' : 'heap-operations', 'tree', nodes, edges);
}

function nQueensScene(state: UnknownRecord): AlgorithmScene {
  const n = Math.max(1, Math.min(8, asNumber(state.n, asArray(state.queens).length || 1)));
  const queens = asNumbers(state.queens);
  const attempt = pair(state.tryCell);
  const conflict = asBoolean(state.conflict);
  const cellSize = Math.max(48, Math.min(84, Math.floor(400 / n)));
  const cellH = Math.max(34, Math.round(cellSize * 0.7));
  const cellGapX = cellSize + 4;
  const cellGapY = cellH + 4;
  const stateX = 52 + n * cellGapX;
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  const attacks = (row: number, col: number) =>
    queens.some(
      (queenCol, queenRow) =>
        queenCol >= 0 &&
        (queenCol === col || Math.abs(queenCol - col) === Math.abs(queenRow - row)),
    );
  for (let row = 0; row < n; row++) {
    for (let col = 0; col < n; col++) {
      const queen = queens[row] === col;
      const candidate = attempt?.[0] === row && attempt[1] === col;
      const attacked = !queen && attacks(row, col);
      nodes.push(
        makeNode(
          `queen-${row}-${col}`,
          20 + col * cellGapX,
          16 + row * cellGapY,
          queen ? '♛' : '·',
          queen
            ? 'queen'
            : candidate
              ? conflict
                ? 'conflict'
                : 'candidate'
              : attacked
                ? 'attacked'
                : 'open',
          {
            eyebrow: `${row + 1},${col + 1}`,
            pointers: candidate ? ['try'] : [],
            tone: queen
              ? 'good'
              : candidate
                ? conflict
                  ? 'warn'
                  : 'active'
                : attacked
                  ? 'muted'
                  : 'idle',
            index: row * n + col,
            variant: (row + col) % 2 === 0 ? 'board-light' : 'board-dark',
            width: cellSize,
            height: cellH,
          },
        ),
      );
    }
  }
  if (attempt) {
    queens.forEach((queenCol, queenRow) => {
      if (
        queenCol >= 0 &&
        (queenCol === attempt[1] ||
          Math.abs(queenCol - attempt[1]) === Math.abs(queenRow - attempt[0]))
      ) {
        edges.push(
          makeEdge(
            `queen-attack-${queenRow}`,
            `queen-${queenRow}-${queenCol}`,
            `queen-${attempt[0]}-${attempt[1]}`,
            { active: conflict },
          ),
        );
      }
    });
  }
  nodes.push(
    makeNode(
      'queen-state',
      stateX,
      56,
      `${format(state.placedRows)} / ${n}`,
      asBoolean(state.solved)
        ? 'solution found'
        : attempt
          ? `try r${attempt[0] + 1} c${attempt[1] + 1}`
          : 'choose a square',
      {
        eyebrow: 'queens placed',
        details: [
          `${format(state.placements)} placements`,
          `${format(state.backtracks)} backtracks`,
        ],
        tone: asBoolean(state.solved) ? 'good' : conflict ? 'warn' : 'active',
        width: 188,
        height: 98,
      },
    ),
  );
  const frontierRow = Math.min(n - 1, Math.max(0, asNumber(state.placedRows)));
  const openColumns = Array.from({ length: n }, (_, col) => col).filter(
    (col) => !attacks(frontierRow, col),
  );
  nodes.push(
    makeNode(
      'queen-frontier',
      stateX,
      194,
      asBoolean(state.solved) ? 'complete' : `row ${frontierRow + 1}`,
      asBoolean(state.solved)
        ? `${n} queens safe`
        : `${openColumns.length} safe column${openColumns.length === 1 ? '' : 's'}`,
      {
        eyebrow: 'search frontier',
        details: [openColumns.length ? openColumns.map((col) => col + 1).join(' · ') : 'backtrack'],
        tone: asBoolean(state.solved) ? 'good' : openColumns.length ? 'active' : 'warn',
        width: 188,
        height: 86,
      },
    ),
  );
  edges.push(makeEdge('queen-frontier-edge', 'queen-state', 'queen-frontier', { active: true }));
  if (attempt) {
    edges.push(
      makeEdge(
        'queen-candidate-state',
        `queen-${attempt[0]}-${attempt[1]}`,
        'queen-state',
        { active: true },
      ),
    );
  }
  return finish('n-queens', 'grid', nodes, edges);
}

function intervalScene(state: UnknownRecord): AlgorithmScene {
  const intervals = pairs(state.sorted);
  const statuses = asArray(state.status).map((item) => asString(item, 'pending'));
  const current = asNullableNumber(state.cur);
  const tMin = asNumber(
    state.tMin,
    intervals.length ? Math.min(...intervals.map((item) => item[0])) : 0,
  );
  const tMax = asNumber(
    state.tMax,
    intervals.length ? Math.max(...intervals.map((item) => item[1])) : 1,
  );
  const span = Math.max(1, tMax - tMin);
  const nodes = intervals.map(([start, end], index) => {
    const status = statuses[index] ?? 'pending';
    const width = Math.max(80, ((end - start) / span) * 520);
    return makeNode(
      `interval-${index}`,
      28 + ((start - tMin) / span) * 520,
      34 + index * 48,
      `[${start}, ${end}]`,
      `${end - start} units`,
      {
        eyebrow: status,
        pointers: current === index ? ['current'] : [],
        tone:
          status === 'accepted'
            ? 'good'
            : status === 'rejected'
              ? 'muted'
              : current === index || status === 'current'
                ? 'active'
                : 'idle',
        index,
        width,
        height: 42,
      },
    );
  });
  const edges: Edge[] = [];
  const accepted = intervals
    .map((_, index) => index)
    .filter((index) => statuses[index] === 'accepted');
  accepted.slice(0, -1).forEach((index, offset) => {
    edges.push(
      makeEdge(
        `interval-choice-${index}`,
        `interval-${index}`,
        `interval-${accepted[offset + 1]!}`,
        { emphasized: true },
      ),
    );
  });
  const gateX = 28 + ((asNumber(state.lastEnd) - tMin) / span) * 520;
  nodes.push(
    makeNode('interval-gate', gateX, 2, `t = ${format(state.lastEnd)}`, 'last accepted end', {
      eyebrow: 'greedy gate',
      tone: 'active',
      width: 116,
      height: 46,
    }),
    makeNode(
      'interval-result',
      590,
      92,
      `${format(state.acceptedCount)} chosen`,
      `${tMin} → ${tMax}`,
      {
        eyebrow: 'activity selection',
        details: [current === null ? 'scan complete' : `candidate ${current}`],
        tone: current === null && intervals.length > 0 ? 'good' : 'active',
        width: 142,
        height: 86,
      },
    ),
  );
  if (current !== null && intervals[current]) {
    edges.push(
      makeEdge('interval-gate-edge', 'interval-gate', `interval-${current}`, { active: true }),
    );
  }
  return finish('interval-scheduling', 'sequence', nodes, edges);
}

export function deriveCuratedScene(
  meta: AlgorithmCanvasMeta,
  state: unknown,
  moveType: string,
): AlgorithmScene | null {
  if (!isRecord(state)) return null;
  switch (meta.id) {
    case 'union-find':
      return unionFindScene(state);
    case 'tree-traversals':
      return treeTraversalScene(state);
    case 'trie':
      return trieScene(state);
    case 'binary-search':
      return binarySearchScene(state, false);
    case 'binary-search-recursive':
      return binarySearchScene(state, true);
    case 'two-sum-sorted':
      return twoSumScene(state);
    case 'max-subarray-sum-k':
      return maxWindowScene(state);
    case 'longest-substring':
      return longestSubstringScene(state, moveType);
    case 'reverse-linked-list':
      return linkedListScene(state, false);
    case 'linked-list-cycle':
      return linkedListScene(state, true);
    case 'bubble-sort':
    case 'selection-sort':
    case 'insertion-sort':
    case 'quick-sort':
      return sortScene(meta.id, state, moveType);
    case 'merge-sort':
      return mergeSortScene(state, moveType);
    case 'heap-sort':
      return heapScene(state, true);
    case 'heap-operations':
      return heapScene(state, false);
    case 'n-queens':
      return nQueensScene(state);
    case 'interval-scheduling':
      return intervalScene(state);
    default:
      return null;
  }
}
