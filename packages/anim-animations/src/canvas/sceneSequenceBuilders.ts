import type { Edge } from '@xyflow/react';
import {
  appendStateNode,
  compactLane,
  edge,
  finish,
  formatValue,
  indexSet,
  isPrimitive,
  isPrimitiveArray,
  isRecord,
  node,
  pointerMap,
  primarySequence,
  scalarEntries,
  semanticMatch,
  sequenceTone,
  type AlgorithmCanvasMeta,
  type AlgorithmNode,
  type AlgorithmScene,
  type Primitive,
  type UnknownRecord,
} from './scenePrimitives';

export {
  geometryScene,
  intervalTimelineScene,
  polarAngleScene,
  rectangleScene,
  skylineScene,
  taskScheduleScene,
} from './sceneGeometryTimelineBuilders';
export { dynamicProgrammingScene, matrixScene, structuredArrayScene } from './sceneGridDpBuilders';

export function hashMapScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (
    meta.category !== 'hash-maps' &&
    !semanticMatch(meta, ['hash map', 'frequency', 'top k', 'element count', 'as key'])
  ) {
    return null;
  }
  const root = node(
    'map-root',
    { x: 292, y: 20 },
    {
      eyebrow: 'hash structure',
      label: moveType.toLowerCase().replace(/_/g, ' '),
      value: meta.title,
      tone: 'active',
      axis: 'TB',
    },
    { width: 176, height: 78 },
  );
  const pairSource = Object.entries(state)
    .map(([key, value]) => ({ key, value }))
    .find(
      ({ value }) =>
        Array.isArray(value) &&
        value.length > 0 &&
        value.every(
          (item) =>
            Array.isArray(item) && item.length >= 2 && isPrimitive(item[0]) && isPrimitive(item[1]),
        ),
    );
  const recordSource = Object.entries(state)
    .map(([key, value]) => ({ key, value }))
    .find(({ value }) => isRecord(value) && Object.keys(value).length > 0);
  const entries: { key: string; value: unknown }[] = pairSource
    ? (pairSource.value as unknown[]).slice(0, 16).map((item, index) => ({
        key: formatValue((item as unknown[])[0] ?? index, 16),
        value: (item as unknown[])[1],
      }))
    : recordSource && isRecord(recordSource.value)
      ? Object.entries(recordSource.value)
          .slice(0, 16)
          .map(([key, value]) => ({ key, value }))
      : scalarEntries(state).map(([key, value]) => ({ key, value }));
  const display = entries.length > 0 ? entries : [{ key: 'bucket', value: 'empty' }];
  const activeKey = formatValue(state.key ?? state.current ?? state.word ?? state.value, 16);
  const nodes = [
    root,
    ...display.map((item, index) => {
      const active = activeKey !== '—' && item.key === activeKey;
      return node(
        `map-entry-${index}`,
        { x: 18 + index * 104, y: 146 + (index % 2) * 82 },
        {
          eyebrow: `bucket ${index}`,
          label: item.key,
          value: formatValue(item.value, 18),
          pointers: active ? ['lookup'] : [],
          tone: active ? 'active' : 'good',
          axis: 'TB',
          index,
        },
        { width: 92, height: 66 },
      );
    }),
  ];
  const edges = nodes
    .slice(1)
    .map((item, index) =>
      edge(`map-edge-${index}`, root.id, item.id, item.data.tone === 'active', 'TB'),
    );
  return appendStateNode(finish('tree', nodes, edges), state, moveType);
}

export function sortingScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (!semanticMatch(meta, ['sorting', 'sort'])) return null;
  const primary = primarySequence(state);
  if (!primary || !primary.values.every((value) => typeof value === 'number')) return null;
  const values = primary.values as number[];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pointers = pointerMap(state, values.length);
  const compare = indexSet(state, ['compare', 'comparing']);
  const swaps = indexSet(state, ['swap', 'swapping']);
  const settled = indexSet(state, ['sorted', 'settled']);
  const sortedFrom = typeof state.sortedFrom === 'number' ? state.sortedFrom : values.length;
  const sortedUpto = typeof state.sortedUpto === 'number' ? state.sortedUpto : 0;
  const nodes = values.map((value, index) => {
    const height = 54 + ((value - min) / Math.max(1, max - min)) * 82;
    const fixed = settled.has(index) || index >= sortedFrom || index < sortedUpto;
    return node(
      `sort-${index}`,
      { x: 20 + index * 66, y: 194 - height },
      {
        eyebrow: `${primary.key}[${index}]`,
        label: String(value),
        value: pointers.get(index)?.join(' · ') || `index ${index}`,
        pointers: pointers.get(index) ?? [],
        tone: fixed ? 'good' : swaps.has(index) ? 'active' : compare.has(index) ? 'warn' : 'idle',
        axis: 'LR',
        index,
        variant: 'bar',
      },
      { width: 54, height },
    );
  });
  const edges: Edge[] = [];
  const activeIndices = [...new Set([...compare, ...swaps])].filter(
    (index) => index >= 0 && index < values.length,
  );
  if (activeIndices.length >= 2) {
    edges.push(
      edge('sort-operation', `sort-${activeIndices[0]}`, `sort-${activeIndices[1]}`, true),
    );
  }
  const scene = finish('sequence', nodes, edges);
  return appendStateNode(scene, state, moveType);
}

export function multiLaneSequenceScene(
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  const overlayKeys = new Set([
    'compare',
    'swap',
    'active',
    'frontier',
    'taken',
    'sorted',
    'settled',
    'dead',
    'removed',
    'visited',
    'seen',
    'status',
  ]);
  const lanes = Object.entries(state)
    .filter(([key]) => !overlayKeys.has(key))
    .flatMap(([key, value]) => {
      const lane = compactLane(value);
      if (lane) return [{ key, values: lane.slice(0, 18) }];
      if (typeof value === 'string' && value.length > 0 && value.length <= 24) {
        return [{ key, values: [...value] as Primitive[] }];
      }
      return [];
    })
    .slice(0, 3);
  if (lanes.length < 2) return null;
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  lanes.forEach((lane, laneIndex) => {
    const y = 30 + laneIndex * 108;
    nodes.push(
      node(
        `lane-label-${laneIndex}`,
        { x: 12, y: y + 4 },
        {
          eyebrow: laneIndex === 0 ? 'input lane' : 'derived lane',
          label: lane.key,
          value: `${lane.values.length} items`,
          tone: laneIndex === 0 ? 'idle' : 'good',
          axis: 'LR',
        },
        { width: 104, height: 58 },
      ),
    );
    const pointers = pointerMap(state, lane.values.length);
    lane.values.forEach((value, index) => {
      const id = `lane-${laneIndex}-${index}`;
      const active = pointers.has(index);
      nodes.push(
        node(
          id,
          { x: 136 + index * 56, y },
          {
            eyebrow: `${lane.key}[${index}]`,
            label: formatValue(value, 12),
            value: active ? pointers.get(index)!.join(' · ') : `index ${index}`,
            pointers: active ? pointers.get(index)! : [],
            tone: active ? 'active' : laneIndex === 0 ? 'idle' : 'good',
            axis: 'LR',
            index,
          },
          { width: 48, height: 64 },
        ),
      );
      if (index > 0) {
        edges.push(
          edge(
            `lane-edge-${laneIndex}-${index - 1}`,
            `lane-${laneIndex}-${index - 1}`,
            id,
            active || pointers.has(index - 1),
          ),
        );
      }
    });
    if (lane.values.length > 0) {
      edges.push(
        edge(
          `lane-label-edge-${laneIndex}`,
          `lane-label-${laneIndex}`,
          `lane-${laneIndex}-0`,
          false,
        ),
      );
    }
  });
  const read = [state.read, state.i, state.left, state.current].find(
    (value): value is number => typeof value === 'number',
  );
  const write = [state.write, state.writeIdx, state.j, state.out].find(
    (value): value is number => typeof value === 'number',
  );
  if (
    read !== undefined &&
    write !== undefined &&
    lanes[0]?.values[read] !== undefined &&
    lanes[1]?.values[write] !== undefined
  ) {
    edges.push(edge('lane-transfer', `lane-0-${read}`, `lane-1-${write}`, true));
  }
  const scene = finish('sequence', nodes, edges);
  return appendStateNode(scene, state, moveType);
}

export function priorityQueueScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  const heapKeys = ['heap', 'low', 'high', 'maxH', 'minH', 'busy', 'avail'];
  const heaps = heapKeys
    .map((key) => [key, state[key]] as const)
    .filter(
      (entry): entry is readonly [string, unknown[]] =>
        Array.isArray(entry[1]) && entry[1].length > 0,
    )
    .slice(0, 3);
  if (heaps.length === 0) return null;
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  let maxDepth = 0;
  heaps.forEach(([key, values], laneIndex) => {
    const offsetX = laneIndex * 286;
    nodes.push(
      node(
        `heap-label-${laneIndex}`,
        { x: offsetX + 82, y: 0 },
        {
          eyebrow: laneIndex === 0 ? 'priority queue' : 'companion heap',
          label: key,
          value: `${values.length} items`,
          tone: laneIndex === 0 ? 'active' : 'idle',
          axis: 'TB',
        },
        { width: 122, height: 48 },
      ),
    );
    values.slice(0, 15).forEach((raw, index) => {
      const depth = Math.floor(Math.log2(index + 1));
      maxDepth = Math.max(maxDepth, depth);
      const first = 2 ** depth - 1;
      const slot = index - first;
      const slots = 2 ** depth;
      const x = offsetX + 18 + ((slot + 0.5) / slots) * 236;
      const active = raw === state.added || raw === state.popped || raw === state.kth;
      const label = isRecord(raw)
        ? (raw.val ??
          raw.value ??
          raw.price ??
          raw.freeTime ??
          raw.end ??
          raw.id ??
          raw.room ??
          index)
        : raw;
      const detail = isRecord(raw)
        ? Object.entries(raw)
            .filter((pair): pair is [string, Primitive] => isPrimitive(pair[1]))
            .slice(0, 2)
            .map(([name, value]) => `${name}=${formatValue(value, 10)}`)
            .join(' · ')
        : index === 0
          ? 'root'
          : `index ${index}`;
      nodes.push(
        node(
          `heap-${laneIndex}-${index}`,
          { x, y: 66 + depth * 78 },
          {
            eyebrow: `${key}[${index}]`,
            label: formatValue(label, 14),
            value: detail,
            pointers: active ? ['active'] : [],
            tone: active ? 'active' : index === 0 ? 'good' : 'idle',
            axis: 'TB',
            index,
          },
          { width: 72, height: 58 },
        ),
      );
      if (index > 0) {
        const parent = Math.floor((index - 1) / 2);
        edges.push(
          edge(
            `heap-edge-${laneIndex}-${index}`,
            `heap-${laneIndex}-${parent}`,
            `heap-${laneIndex}-${index}`,
            active,
            'TB',
          ),
        );
      } else {
        edges.push(
          edge(
            `heap-label-edge-${laneIndex}`,
            `heap-label-${laneIndex}`,
            `heap-${laneIndex}-0`,
            false,
            'TB',
          ),
        );
      }
    });
  });
  const output = ['answers', 'medians', 'out', 'result', 'cnt']
    .map((key) => [key, state[key]] as const)
    .find((entry): entry is readonly [string, Primitive[]] => isPrimitiveArray(entry[1]));
  if (output) {
    const y = 94 + (maxDepth + 1) * 78;
    output[1].slice(0, 12).forEach((value, index) => {
      nodes.push(
        node(
          `heap-output-${index}`,
          { x: 30 + index * 62, y },
          {
            eyebrow: `${output[0]}[${index}]`,
            label: formatValue(value, 12),
            value: 'emitted',
            tone: index === output[1].length - 1 ? 'active' : 'good',
            axis: 'LR',
            index,
          },
          { width: 54, height: 52 },
        ),
      );
      if (index > 0) {
        edges.push(
          edge(
            `heap-output-edge-${index}`,
            `heap-output-${index - 1}`,
            `heap-output-${index}`,
            index === output[1].length - 1,
          ),
        );
      }
    });
  }
  return appendStateNode(finish('tree', nodes, edges), state, moveType);
}

export function versionHistoryScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  const raw = Array.isArray(state.snaps)
    ? state.snaps
    : Array.isArray(state.history)
      ? state.history
      : null;
  if (!raw || raw.length === 0 || raw.length > 16) return null;
  const rows: unknown[][] = raw.every((item) => Array.isArray(item)) ? (raw as unknown[][]) : [raw];
  const valid = rows.every((row) =>
    row.every(
      (item) =>
        isRecord(item) ||
        (Array.isArray(item) && item.length >= 2 && item.length <= 4 && item.every(isPrimitive)),
    ),
  );
  if (!valid) return null;
  const activeVersion = [state.sid, state.version].find(
    (value): value is number => typeof value === 'number',
  );
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  rows.slice(0, 8).forEach((row, rowIndex) => {
    const y = 24 + rowIndex * 82;
    nodes.push(
      node(
        `history-label-${rowIndex}`,
        { x: 12, y },
        {
          eyebrow: rows.length === 1 ? 'version chain' : `array index ${rowIndex}`,
          label: rows.length === 1 ? 'history' : `[${rowIndex}]`,
          value: `${row.length} revisions`,
          tone: 'idle',
          axis: 'LR',
        },
        { width: 104, height: 56 },
      ),
    );
    row.slice(0, 10).forEach((item, index) => {
      const version = Array.isArray(item)
        ? item[0]
        : isRecord(item)
          ? (item.version ?? item.snapId ?? index)
          : index;
      const value = Array.isArray(item)
        ? item[1]
        : isRecord(item)
          ? (item.value ?? item.val ?? formatValue(item, 20))
          : item;
      const active = activeVersion !== undefined && version === activeVersion;
      const id = `history-${rowIndex}-${index}`;
      nodes.push(
        node(
          id,
          { x: 138 + index * 90, y },
          {
            eyebrow: `version ${formatValue(version, 8)}`,
            label: formatValue(value, 16),
            value: active ? moveType.toLowerCase().replace(/_/g, ' ') : 'snapshot',
            pointers: active ? ['current'] : [],
            tone: active ? 'active' : 'good',
            axis: 'LR',
            index,
          },
          { width: 78, height: 56 },
        ),
      );
      edges.push(
        edge(
          `history-edge-${rowIndex}-${index}`,
          index === 0 ? `history-label-${rowIndex}` : `history-${rowIndex}-${index - 1}`,
          id,
          active,
        ),
      );
    });
  });
  return appendStateNode(finish('sequence', nodes, edges), state, moveType);
}

export function numericRangeScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (!semanticMatch(meta, ['binary search', 'square root', 'random number', 'number range'])) {
    return null;
  }
  const low =
    typeof state.lo === 'number' ? state.lo : typeof state.low === 'number' ? state.low : null;
  const high =
    typeof state.hi === 'number' ? state.hi : typeof state.high === 'number' ? state.high : null;
  if (low === null || high === null || high < low) return null;
  const span = high - low;
  const values =
    span <= 24
      ? Array.from({ length: span + 1 }, (_, index) => low + index)
      : Array.from({ length: 13 }, (_, index) => Math.round(low + (span * index) / 12));
  const active = [state.mid, state.pick, state.ans, state.check].find(
    (value): value is number => typeof value === 'number',
  );
  const nodes = values.map((value, index) =>
    node(
      `range-${index}`,
      { x: 20 + index * 62, y: 122 },
      {
        eyebrow:
          index === 0 ? 'low bound' : index === values.length - 1 ? 'high bound' : 'candidate',
        label: String(value),
        value: active === value ? moveType.toLowerCase().replace(/_/g, ' ') : 'range',
        pointers: active === value ? ['active'] : [],
        tone: active === value ? 'active' : value === state.result ? 'good' : 'idle',
        axis: 'LR',
        index,
      },
      { width: 54, height: 58 },
    ),
  );
  const edges = nodes
    .slice(0, -1)
    .map((item, index) =>
      edge(`range-edge-${index}`, item.id, nodes[index + 1]!.id, active === values[index + 1]),
    );
  return appendStateNode(finish('sequence', nodes, edges), state, moveType);
}

export function sequenceScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  const primary = primarySequence(state);
  if (!primary) return null;
  const isTree =
    primary.key === 'tree' ||
    meta.id.includes('tree') ||
    meta.id.includes('trie') ||
    meta.category?.includes('tree') ||
    meta.category?.includes('trie') ||
    meta.tags?.some((tag) => tag.includes('tree') || tag.includes('trie'));
  const pointers = pointerMap(state, primary.values.length);
  const emphasis = indexSet(state, ['compare', 'swap', 'active', 'frontier']);
  const settled = indexSet(state, ['taken', 'sorted', 'settled']);
  const muted = indexSet(state, ['dead', 'removed', 'visited']);
  const scanIndex =
    typeof state.i === 'number' && Number.isInteger(state.i) ? (state.i as number) : null;
  const toneOpts = {
    bestUpdated: state.bestUpdated === true,
    swapMove: /swap/i.test(moveType),
  };

  if (isTree) {
    const nodes: AlgorithmNode[] = [];
    const edges: Edge[] = [];
    primary.values.forEach((value, index) => {
      if (value === null) return;
      const depth = Math.floor(Math.log2(index + 1));
      const first = 2 ** depth - 1;
      const slot = index - first;
      const slots = 2 ** depth;
      const x = slots === 1 ? 290 : (slot / (slots - 1)) * 580;
      nodes.push(
        node(
          `item-${index}`,
          { x, y: depth * 104 },
          {
            eyebrow: `${primary.key}[${index}]`,
            label: formatValue(value, 18),
            value: pointers.get(index)?.join(' · ') || `depth ${depth}`,
            pointers: pointers.get(index) ?? [],
            tone: sequenceTone(index, value, pointers, emphasis, settled, muted, null, toneOpts),
            axis: 'TB',
            index,
          },
          { width: 82, height: 68 },
        ),
      );
      if (index > 0) {
        const parent = Math.floor((index - 1) / 2);
        if (primary.values[parent] !== null) {
          edges.push(
            edge(
              `tree-edge-${parent}-${index}`,
              `item-${parent}`,
              `item-${index}`,
              pointers.has(index),
              'TB',
            ),
          );
        }
      }
    });
    return appendStateNode(finish('tree', nodes, edges), state, moveType);
  }

  const columns = Math.min(10, Math.max(1, primary.values.length));
  // Default cell is 112 wide — keep a clear seam so ports/edges do not collide.
  const cellStepX = 128;
  const cellStepY = 98;
  const nodes = primary.values.map((value, index) =>
    node(
      `item-${index}`,
      { x: (index % columns) * cellStepX, y: Math.floor(index / columns) * cellStepY },
      {
        eyebrow: `${primary.key}[${index}]`,
        label: formatValue(value, 18),
        value: pointers.get(index)?.join(' · ') || 'value',
        pointers: pointers.get(index) ?? [],
        tone: sequenceTone(index, value, pointers, emphasis, settled, muted, scanIndex, toneOpts),
        axis: 'LR',
        index,
      },
    ),
  );
  // Adjacency rails stay quiet — accent belongs on the live-state link (or a
  // true two-pointer seam when both ends are live).
  const edges = nodes
    .slice(0, -1)
    .map((item, index) =>
      edge(
        `sequence-edge-${index}`,
        item.id,
        nodes[index + 1]!.id,
        pointers.has(index) && pointers.has(index + 1),
      ),
    );
  return appendStateNode(finish('sequence', nodes, edges), state, moveType);
}
