import type { Edge } from '@xyflow/react';
import {
  appendStateNode,
  compactLane,
  coordinate,
  coordinateSet,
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
  type CanvasAxis,
  type Primitive,
  type UnknownRecord,
} from './scenePrimitives';

export function intervalTimelineScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (!semanticMatch(meta, ['interval', 'meeting', 'calendar', 'range-module', 'skyline'])) {
    return null;
  }
  const collection = [
    state.intervals,
    state.meetings,
    state.ins,
    state.cells,
    state.jobs,
    state.sorted,
    state.ranges,
    state.bookings,
    state.calendar,
    state.events,
  ]
    .find((value) => Array.isArray(value) && value.length > 0);
  const singleton = [state.meeting, state.x]
    .find(
      (value) =>
        (Array.isArray(value) && value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') ||
        (isRecord(value) && typeof (value.start ?? value.s) === 'number' && typeof (value.end ?? value.e) === 'number'),
    );
  const rawIntervals = Array.isArray(collection) ? collection : singleton === undefined ? null : [singleton];
  if (!Array.isArray(rawIntervals)) return null;
  const intervals = rawIntervals.flatMap<{
    start: number;
    end: number;
    raw: unknown;
  }>((value) => {
      if (Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number') {
        return [{ start: value[0], end: value[1], raw: value }];
      }
      if (!isRecord(value)) return [];
      const start = value.start ?? value.s ?? value.from ?? value.left;
      const end = value.end ?? value.e ?? value.to ?? value.right;
      return typeof start === 'number' && typeof end === 'number'
        ? [{ start, end, raw: value }]
        : [];
    }).slice(0, 18);
  if (intervals.length === 0) return null;
  const min = Math.min(...intervals.map((item) => item.start));
  const max = Math.max(...intervals.map((item) => item.end));
  const span = Math.max(1, max - min);
  const lanes: number[] = [];
  const accepted = indexSet(state, ['accepted', 'chosen', 'selected']);
  const rejected = indexSet(state, ['rejected', 'removed']);
  const current = [state.cur, state.current, state.i, state.index]
    .find((value): value is number => typeof value === 'number');
  const nodes = intervals.map((item, index) => {
    let lane = lanes.findIndex((end) => end <= item.start);
    if (lane < 0) {
      lane = lanes.length;
      lanes.push(item.end);
    } else {
      lanes[lane] = item.end;
    }
    const width = Math.max(72, ((item.end - item.start) / span) * 500);
    return node(
      `timeline-${index}`,
      { x: 24 + ((item.start - min) / span) * 500, y: 50 + lane * 64 },
      {
        eyebrow: `interval ${index}`,
        label: `[${item.start}, ${item.end}]`,
        value: `${item.end - item.start} units`,
        details: [],
        pointers: current === index ? ['current'] : [],
        tone: accepted.has(index)
          ? 'good'
          : rejected.has(index)
            ? 'muted'
            : current === index
              ? 'active'
              : 'idle',
        axis: 'LR',
        index,
        variant: 'interval',
      },
      { width, height: 48 },
    );
  });
  const edges = [...accepted]
    .sort((a, b) => a - b)
    .slice(0, -1)
    .flatMap((index, offset, selected) => {
      const next = selected[offset + 1];
      return next === undefined
        ? []
        : [edge(`timeline-choice-${index}`, `timeline-${index}`, `timeline-${next}`, false)];
    });
  const gate = state.lastEnd ?? state.time ?? state.cursor;
  if (typeof gate === 'number') {
    nodes.push(
      node(
        'timeline-gate',
        { x: 24 + ((gate - min) / span) * 500, y: 4 },
        {
          eyebrow: 'time gate',
          label: `t = ${gate}`,
          value: moveType.toLowerCase().replace(/_/g, ' '),
          tone: 'active',
          axis: 'TB',
        },
        { width: 108, height: 44 },
      ),
    );
    if (current !== undefined && intervals[current]) {
      edges.push(edge('timeline-gate-edge', 'timeline-gate', `timeline-${current}`, true, 'TB'));
    }
  }
  return finish('timeline', nodes, edges);
}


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
    .map((item, index) => edge(`map-edge-${index}`, root.id, item.id, item.data.tone === 'active', 'TB'));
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
        tone: fixed
          ? 'good'
          : swaps.has(index)
            ? 'active'
            : compare.has(index)
              ? 'warn'
              : 'idle',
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
      edge(
        'sort-operation',
        `sort-${activeIndices[0]}`,
        `sort-${activeIndices[1]}`,
        true,
      ),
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
        edge(`lane-label-edge-${laneIndex}`, `lane-label-${laneIndex}`, `lane-${laneIndex}-0`, false),
      );
    }
  });
  const read = [state.read, state.i, state.left, state.current]
    .find((value): value is number => typeof value === 'number');
  const write = [state.write, state.writeIdx, state.j, state.out]
    .find((value): value is number => typeof value === 'number');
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
    .filter((entry): entry is readonly [string, unknown[]] => Array.isArray(entry[1]) && entry[1].length > 0)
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
        ? raw.val ?? raw.value ?? raw.price ?? raw.freeTime ?? raw.end ?? raw.id ?? raw.room ?? index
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
        edges.push(edge(`heap-edge-${laneIndex}-${index}`, `heap-${laneIndex}-${parent}`, `heap-${laneIndex}-${index}`, active, 'TB'));
      } else {
        edges.push(edge(`heap-label-edge-${laneIndex}`, `heap-label-${laneIndex}`, `heap-${laneIndex}-0`, false, 'TB'));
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
      if (index > 0) edges.push(edge(`heap-output-edge-${index}`, `heap-output-${index - 1}`, `heap-output-${index}`, index === output[1].length - 1));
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
  const rows: unknown[][] = raw.every((item) => Array.isArray(item))
    ? (raw as unknown[][])
    : [raw];
  const valid = rows.every((row) =>
    row.every(
      (item) =>
        isRecord(item) ||
        (Array.isArray(item) && item.length >= 2 && item.length <= 4 && item.every(isPrimitive)),
    ),
  );
  if (!valid) return null;
  const activeVersion = [state.sid, state.version]
    .find((value): value is number => typeof value === 'number');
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
          ? item.version ?? item.snapId ?? index
          : index;
      const value = Array.isArray(item)
        ? item[1]
        : isRecord(item)
          ? item.value ?? item.val ?? formatValue(item, 20)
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

export function numericRangeScene(meta: AlgorithmCanvasMeta, state: UnknownRecord, moveType: string): AlgorithmScene | null {
  if (!semanticMatch(meta, ['binary search', 'square root', 'random number', 'number range'])) return null;
  const low = typeof state.lo === 'number' ? state.lo : typeof state.low === 'number' ? state.low : null;
  const high = typeof state.hi === 'number' ? state.hi : typeof state.high === 'number' ? state.high : null;
  if (low === null || high === null || high < low) return null;
  const span = high - low;
  const values = span <= 24
    ? Array.from({ length: span + 1 }, (_, index) => low + index)
    : Array.from({ length: 13 }, (_, index) => Math.round(low + (span * index) / 12));
  const active = [state.mid, state.pick, state.ans, state.check]
    .find((value): value is number => typeof value === 'number');
  const nodes = values.map((value, index) =>
    node(
      `range-${index}`,
      { x: 20 + index * 62, y: 122 },
      {
        eyebrow: index === 0 ? 'low bound' : index === values.length - 1 ? 'high bound' : 'candidate',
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
  const edges = nodes.slice(0, -1).map((item, index) => edge(`range-edge-${index}`, item.id, nodes[index + 1]!.id, active === values[index + 1]));
  return appendStateNode(finish('sequence', nodes, edges), state, moveType);
}

export function polarAngleScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  if (!isPrimitiveArray(state.angles) || !state.angles.every((value) => typeof value === 'number')) return null;
  const angles = (state.angles as number[]).slice(0, 24);
  const center = coordinate(state.location) ?? [0, 0];
  const active = new Set<number>();
  if (typeof state.i === 'number') active.add(state.i);
  if (typeof state.j === 'number') active.add(state.j % Math.max(1, angles.length));
  const nodes: AlgorithmNode[] = [
    node(
      'polar-origin',
      { x: 310, y: 162 },
      {
        eyebrow: 'viewpoint',
        label: `${center[0]}, ${center[1]}`,
        value: `${formatValue(state.angle ?? 360)}° window`,
        tone: 'active',
        axis: 'LR',
      },
      { width: 92, height: 66 },
    ),
  ];
  const edges: Edge[] = [];
  angles.forEach((angle, index) => {
    const radians = (angle * Math.PI) / 180;
    const id = `polar-${index}`;
    nodes.push(
      node(
        id,
        { x: 322 + Math.cos(radians) * 250, y: 174 - Math.sin(radians) * 132 },
        {
          eyebrow: `ray ${index}`,
          label: `${Math.round(angle * 10) / 10}°`,
          value: active.has(index) ? moveType.toLowerCase().replace(/_/g, ' ') : 'visible point',
          pointers: active.has(index) ? ['window'] : [],
          tone: active.has(index) ? 'active' : 'idle',
          axis: 'LR',
          index,
        },
        { width: 72, height: 54 },
      ),
    );
    edges.push(edge(`polar-edge-${index}`, 'polar-origin', id, active.has(index)));
  });
  return appendStateNode(finish('geometry', nodes, edges), state, moveType);
}

export function rectangleScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  const rxA = compactLane(state.rxA);
  const rxB = compactLane(state.rxB);
  const ryA = compactLane(state.ryA);
  const ryB = compactLane(state.ryB);
  if (!rxA || !rxB || !ryA || !ryB || ![rxA, rxB, ryA, ryB].every((lane) => lane.length >= 2 && lane.slice(0, 2).every((value) => typeof value === 'number'))) return null;
  const spans = [
    { id: 'a', x: rxA as number[], y: ryA as number[], tone: 'active' as const },
    { id: 'b', x: rxB as number[], y: ryB as number[], tone: 'good' as const },
  ];
  const minX = Math.min(...spans.flatMap((item) => item.x.slice(0, 2)));
  const maxX = Math.max(...spans.flatMap((item) => item.x.slice(0, 2)));
  const minY = Math.min(...spans.flatMap((item) => item.y.slice(0, 2)));
  const maxY = Math.max(...spans.flatMap((item) => item.y.slice(0, 2)));
  const nodes = spans.map((item) => {
    const left = Math.min(item.x[0]!, item.x[1]!);
    const right = Math.max(item.x[0]!, item.x[1]!);
    const bottom = Math.min(item.y[0]!, item.y[1]!);
    const top = Math.max(item.y[0]!, item.y[1]!);
    return node(
      `rectangle-${item.id}`,
      {
        x: 50 + ((left - minX) / Math.max(1, maxX - minX)) * 460,
        y: 46 + ((maxY - top) / Math.max(1, maxY - minY)) * 230,
      },
      {
        eyebrow: `rectangle ${item.id.toUpperCase()}`,
        label: `x ${left}…${right}`,
        value: `y ${bottom}…${top}`,
        details: [state.axis === null || state.axis === undefined ? 'compare projections' : `${formatValue(state.axis)} axis`],
        tone: item.tone,
        axis: 'LR',
      },
      {
        width: Math.max(118, ((right - left) / Math.max(1, maxX - minX)) * 420),
        height: Math.max(72, ((top - bottom) / Math.max(1, maxY - minY)) * 190),
      },
    );
  });
  return appendStateNode(finish('geometry', nodes, [edge('rectangle-overlap', 'rectangle-a', 'rectangle-b', true)]), state, moveType);
}

export function skylineScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  if (!Array.isArray(state.events) || state.events.length === 0) return null;
  const events = state.events
    .filter(isRecord)
    .flatMap((item) => {
      const x = item.x ?? item.time;
      const height = item.signedHeight ?? item.height ?? item.h;
      return typeof x === 'number' && typeof height === 'number' ? [{ x, height }] : [];
    })
    .slice(0, 24);
  if (events.length === 0) return null;
  const minX = Math.min(...events.map((item) => item.x));
  const maxX = Math.max(...events.map((item) => item.x));
  const maxH = Math.max(1, ...events.map((item) => Math.abs(item.height)));
  const current = typeof state.cur === 'number' ? state.cur : null;
  const nodes = events.map((item, index) =>
    node(
      `skyline-${index}`,
      {
        x: 26 + ((item.x - minX) / Math.max(1, maxX - minX)) * 620,
        y: 238 - (Math.abs(item.height) / maxH) * 178,
      },
      {
        eyebrow: item.height < 0 ? 'building starts' : 'building ends',
        label: `x=${item.x}`,
        value: `h=${Math.abs(item.height)}`,
        pointers: current === index ? ['sweep'] : [],
        tone: current === index ? 'active' : item.height < 0 ? 'good' : 'idle',
        axis: 'LR',
        index,
      },
      { width: 78, height: 58 },
    ),
  );
  const edges = nodes.slice(0, -1).map((item, index) => edge(`skyline-edge-${index}`, item.id, nodes[index + 1]!.id, current === index + 1));
  return appendStateNode(finish('timeline', nodes, edges), state, moveType);
}

export function taskScheduleScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  if (!isPrimitiveArray(state.tasks) || !state.tasks.every((value) => typeof value === 'string')) return null;
  const tasks = (state.tasks as string[]).slice(0, 24);
  const counts = new Map<string, number>();
  tasks.forEach((task) => counts.set(task, (counts.get(task) ?? 0) + 1));
  if (Array.isArray(state.freq)) {
    state.freq.forEach((item) => {
      if (Array.isArray(item) && typeof item[0] === 'string' && typeof item[1] === 'number') {
        counts.set(item[0], item[1]);
      }
    });
  }
  const current = typeof state.i === 'number' ? state.i : null;
  const nodes: AlgorithmNode[] = tasks.map((task, index) =>
    node(
      `task-${index}`,
      { x: 20 + (index % 12) * 58, y: 36 + Math.floor(index / 12) * 72 },
      {
        eyebrow: `slot ${index + 1}`,
        label: task,
        value: current === index ? 'counting' : 'task',
        pointers: current === index ? ['current'] : [],
        tone: current === index ? 'active' : 'idle',
        axis: 'LR',
        index,
      },
      { width: 50, height: 54 },
    ),
  );
  const edges: Edge[] = nodes.slice(0, -1).map((item, index) => edge(`task-edge-${index}`, item.id, nodes[index + 1]!.id, current === index + 1));
  [...counts.entries()].slice(0, 12).forEach(([task, count], index) => {
    const id = `task-frequency-${task}`;
    nodes.push(
      node(
        id,
        { x: 28 + index * 86, y: 218 },
        {
          eyebrow: 'frequency',
          label: task,
          value: `${count} ×`,
          details: [`cooldown ${formatValue(state.n ?? 0)}`],
          tone: count === state.maxF ? 'good' : 'idle',
          axis: 'TB',
        },
        { width: 72, height: 68 },
      ),
    );
    const first = tasks.indexOf(task);
    if (first >= 0) edges.push(edge(`task-frequency-edge-${task}`, `task-${first}`, id, current === first, 'TB'));
  });
  return appendStateNode(finish('grid', nodes, edges), state, moveType);
}

export function dynamicProgrammingScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
  layout: 'grid' | 'sequence',
): AlgorithmScene | null {
  if (
    meta.category !== 'dynamic-programming' &&
    !meta.tags?.some((tag) => ['dp', 'dynamic-programming'].includes(tag.toLowerCase())) &&
    !semanticMatch(meta, ['dynamic programming', 'memoization', 'memo table'])
  ) {
    return null;
  }
  const entry = ['dp', 'memo', 'values', 'costs', 'counts', 'states', 'best']
    .map((key) => [key, state[key]] as const)
    .find((pair): pair is readonly [string, Primitive[]] => isPrimitiveArray(pair[1]));
  const active = [state.i, state.j, state.index, state.current, state.day, state.step]
    .find((value): value is number => typeof value === 'number');
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];
  if (entry) {
    const [key, values] = entry;
    values.slice(0, 24).forEach((value, index) => {
      const id = `dp-${index}`;
      nodes.push(
        node(
          id,
          layout === 'grid'
            ? { x: (index % 8) * 72, y: Math.floor(index / 8) * 72 + 54 }
            : { x: index * 70, y: 124 },
          {
            eyebrow: `${key}[${index}]`,
            label: formatValue(value, 14),
            value: active === index ? 'updating' : 'memoized',
            pointers: active === index ? ['current'] : [],
            tone: active === index ? 'active' : value === null ? 'muted' : 'good',
            axis: layout === 'grid' ? 'TB' : 'LR',
            index,
          },
          { width: 62, height: 58 },
        ),
      );
      if (index > 0) {
        edges.push(
          edge(
            `dp-step-${index - 1}`,
            `dp-${index - 1}`,
            id,
            active === index,
            layout === 'grid' ? 'TB' : 'LR',
          ),
        );
      }
      if (index > 1 && active === index) {
        edges.push(
          edge(
            `dp-skip-${index - 2}`,
            `dp-${index - 2}`,
            id,
            true,
            layout === 'grid' ? 'TB' : 'LR',
          ),
        );
      }
    });
  } else {
    scalarEntries(state).forEach(([key, value], index) => {
      nodes.push(
        node(
          `dp-state-${key}`,
          layout === 'grid'
            ? { x: (index % 4) * 154, y: Math.floor(index / 4) * 102 + 74 }
            : { x: index * 154, y: 126 },
          {
            eyebrow: 'recurrence state',
            label: key,
            value: formatValue(value, 24),
            tone: index === Math.max(0, scalarEntries(state).length - 1) ? 'active' : 'idle',
            axis: layout === 'grid' ? 'TB' : 'LR',
          },
          { width: 136, height: 76 },
        ),
      );
      if (index > 0) {
        edges.push(
          edge(
            `dp-state-edge-${index - 1}`,
            nodes[index - 1]!.id,
            nodes[index]!.id,
            index === scalarEntries(state).length - 1,
            layout === 'grid' ? 'TB' : 'LR',
          ),
        );
      }
    });
  }
  if (nodes.length === 0) {
    const fields = Object.entries(state).slice(0, 6);
    const display = fields.length > 0 ? fields : [['recurrence', 'initialize'] as const];
    display.forEach(([key, value], index) => {
      nodes.push(
        node(
          `dp-field-${key}`,
          layout === 'grid'
            ? { x: (index % 3) * 184, y: Math.floor(index / 3) * 108 + 74 }
            : { x: index * 174, y: 126 },
          {
            eyebrow: 'dp state',
            label: key,
            value: formatValue(value, 28),
            details: [Array.isArray(value) ? `${value.length} states` : 'recurrence input'],
            tone: index === display.length - 1 ? 'active' : 'idle',
            axis: layout === 'grid' ? 'TB' : 'LR',
          },
          { width: 156, height: 82 },
        ),
      );
      if (index > 0) {
        edges.push(
          edge(
            `dp-field-edge-${index - 1}`,
            nodes[index - 1]!.id,
            nodes[index]!.id,
            index === display.length - 1,
            layout === 'grid' ? 'TB' : 'LR',
          ),
        );
      }
    });
  }
  const scene = finish(layout, nodes, edges);
  return appendStateNode(scene, state, moveType);
}

export function geometryScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (
    !semanticMatch(meta, [
      'point',
      'closest',
      'distance',
      'square',
      'overlap',
      'visible',
      'bike',
      'geometry',
    ])
  ) {
    return null;
  }
  const rawPoints = [
    state.points,
    state.pts,
    state.stores,
    state.bikes,
    state.locations,
    state.coordinates,
  ]
    .find((value) => Array.isArray(value) && value.length > 0);
  if (!Array.isArray(rawPoints)) return null;
  const points = rawPoints
    .map(coordinate)
    .filter((item): item is [number, number] => item !== null)
    .slice(0, 28);
  if (points.length === 0) return null;
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const active = [state.current, state.i, state.index, state.closest]
    .find((value): value is number => typeof value === 'number');
  const selected = indexSet(state, ['selected', 'chosen', 'result', 'closest']);
  const nodes = points.map(([x, y], index) =>
    node(
      `point-${index}`,
      {
        x: 30 + ((x - minX) / Math.max(1, maxX - minX)) * 530,
        y: 28 + ((maxY - y) / Math.max(1, maxY - minY)) * 260,
      },
      {
        eyebrow: `point ${index}`,
        label: `${x}, ${y}`,
        value: active === index ? 'inspect' : selected.has(index) ? 'selected' : 'point',
        pointers: active === index ? ['active'] : [],
        tone: active === index ? 'active' : selected.has(index) ? 'good' : 'idle',
        axis: 'LR',
        index,
      },
      { width: 72, height: 58 },
    ),
  );
  const origin = coordinate(state.origin ?? state.source ?? state.center ?? state.worker);
  const edges: Edge[] = [];
  if (origin) {
    nodes.push(
      node(
        'point-origin',
        {
          x: 30 + ((origin[0] - minX) / Math.max(1, maxX - minX)) * 530,
          y: 28 + ((maxY - origin[1]) / Math.max(1, maxY - minY)) * 260,
        },
        {
          eyebrow: 'origin',
          label: `${origin[0]}, ${origin[1]}`,
          value: moveType.toLowerCase().replace(/_/g, ' '),
          tone: 'active',
          axis: 'LR',
        },
        { width: 84, height: 64 },
      ),
    );
    const targets = active === undefined ? [...selected].slice(0, 5) : [active];
    targets.forEach((index) => {
      if (index < 0 || index >= points.length) return;
      edges.push(edge(`point-ray-${index}`, 'point-origin', `point-${index}`, active === index));
    });
  }
  return finish('geometry', nodes, edges);
}

export function structuredArrayScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  const entry = [
    'intervals',
    'meetings',
    'ops',
    'operations',
    'events',
    'requests',
    'rows',
    'nodes',
  ]
    .map((key) => [key, state[key]] as const)
    .find(([, value]) => Array.isArray(value) && value.length > 0 && value.length <= 24);
  if (!entry || !Array.isArray(entry[1])) return null;
  const [key, values] = entry;
  const intervalLike = values.every(
    (value) =>
      Array.isArray(value) && value.length >= 2 && value.length <= 4 && value.every(isPrimitive),
  );
  const recordLike = values.every((value) => isRecord(value));
  if (!intervalLike && !recordLike) return null;

  const active =
    typeof state.current === 'number'
      ? state.current
      : typeof state.i === 'number'
        ? state.i
        : null;
  const nodes = values.map((value, index) => {
    const item = isRecord(value) ? value : null;
    const primitives = item
      ? Object.entries(item)
          .filter((pair): pair is [string, Primitive] => isPrimitive(pair[1]))
          .slice(0, 4)
      : [];
    const label = intervalLike
      ? formatValue(value, 22)
      : formatValue(item?.kind ?? item?.op ?? item?.name ?? item?.id ?? `item ${index}`, 24);
    const detail = intervalLike
      ? meta.category?.includes('interval')
        ? 'interval'
        : 'tuple'
      : primitives
          .slice(0, 2)
          .map(([name, primitive]) => `${name}=${formatValue(primitive, 12)}`)
          .join(' · ');
    return node(
      `structured-${index}`,
      { x: (index % 8) * 104, y: Math.floor(index / 8) * 104 },
      {
        eyebrow: `${key}[${index}]`,
        label,
        value: detail || 'operation',
        details: primitives
          .slice(2)
          .map(([name, primitive]) => `${name}  ${formatValue(primitive, 16)}`),
        pointers: active === index ? ['current'] : [],
        tone: active === index ? 'active' : 'idle',
        axis: 'LR',
        index,
      },
      { width: 94, height: 78 },
    );
  });
  const edges = nodes
    .slice(0, -1)
    .map((item, index) =>
      edge(
        `structured-edge-${index}`,
        item.id,
        nodes[index + 1]!.id,
        active === index || active === index + 1,
      ),
    );
  return appendStateNode(finish('sequence', nodes, edges), state, moveType);
}

export function matrixScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  _moveType: string,
): AlgorithmScene | null {
  const matrixKeys = [
    'board',
    'grid',
    'room',
    'cleaned',
    'matrix',
    'mat',
    'maze',
    'image',
    'rooms',
    'heights',
    'dp',
    'memo',
    'dist',
  ];
  const entries = matrixKeys
    .map((key) => [key, state[key]] as const)
    .filter((entry): entry is readonly [string, Primitive[][]] => {
      const value = entry[1];
      if (!Array.isArray(value) || value.length === 0 || value.length > 10) return false;
      return value.every(
        (row) =>
          Array.isArray(row) && row.length > 0 && row.length <= 12 && row.every(isPrimitive),
      );
    });
  const entry = entries[0];
  if (!entry) return null;
  const [key] = entry;
  const activeCell =
    coordinate(state.active) ??
    coordinate(state.cur) ??
    coordinate(state.cursor) ??
    coordinate(state.neighbor) ??
    coordinate(state.source) ??
    coordinate(state.worker) ??
    coordinate(state.bike) ??
    coordinate(state.tryCell) ??
    coordinate(state.currentCell) ??
    coordinate(state.cell);
  const activeRow =
    activeCell?.[0] ??
    (typeof state.row === 'number'
      ? state.row
      : typeof state.r === 'number'
        ? state.r
        : typeof state.i === 'number'
          ? state.i
          : null);
  const activeCol =
    activeCell?.[1] ??
    (typeof state.col === 'number'
      ? state.col
      : typeof state.c === 'number'
        ? state.c
        : typeof state.j === 'number'
          ? state.j
          : null);
  const failed = coordinate(state.fail) ?? coordinate(state.conflictCell);
  const path = coordinateSet(state.path ?? state.route ?? state.frontier);
  const visited = coordinateSet(state.visitedCells ?? state.seenCells);
  if (Array.isArray(state.visited)) {
    state.visited.forEach((row, r) => {
      if (!Array.isArray(row)) return;
      row.forEach((value, c) => {
        if (value === true) visited.add(`${r}:${c}`);
      });
    });
  }
  const boardLike =
    meta.id.includes('queens') ||
    meta.tags?.some((tag) => ['chess', 'checkerboard'].includes(tag.toLowerCase()));
  const nodes: AlgorithmNode[] = [];
  const displayed = entries.slice(0, 2);
  const dual = displayed.length > 1;
  displayed.forEach(([matrixKey, matrix], lane) => {
    const columns = Math.max(...matrix.map((row) => row.length));
    const cellSize = dual ? Math.max(36, Math.min(56, Math.floor(360 / columns))) : 72;
    const cellH = Math.max(28, Math.round(cellSize * 0.7));
    const gapX = cellSize + (dual ? 4 : 8);
    const gapY = cellH + (dual ? 4 : 8);
    const offsetX = dual ? lane * Math.max(380, columns * gapX + 48) : 0;
    if (dual) {
      nodes.push(
        node(
          `grid-lane-${lane}`,
          { x: offsetX, y: -48 },
          {
            eyebrow: lane === 0 ? 'input' : 'derived table',
            label: matrixKey,
            value: `${matrix.length} × ${columns}`,
            tone: lane === 0 ? 'idle' : 'active',
            axis: 'LR',
          },
          { width: 128, height: 28 },
        ),
      );
    }
    matrix.forEach((row, r) => {
      row.forEach((value, c) => {
        const active = r === activeRow && c === activeCol;
        const cellKey = `${r}:${c}`;
        const rejected = failed?.[0] === r && failed[1] === c;
        const onPath = path.has(cellKey);
        const seen = visited.has(cellKey);
        const id = dual ? `grid-${matrixKey}-${r}-${c}` : `grid-${r}-${c}`;
        nodes.push(
          node(
            id,
            { x: offsetX + c * gapX, y: r * gapY },
            {
              eyebrow: `${matrixKey}[${r},${c}]`,
              label: formatValue(value, 12),
              value: rejected ? 'rejected' : active ? 'active cell' : onPath ? 'path' : 'cell',
              pointers: active ? ['cursor'] : onPath ? ['path'] : [],
              tone: rejected
                ? 'warn'
                : active
                  ? 'active'
                  : onPath
                    ? 'good'
                    : seen
                      ? 'muted'
                      : 'idle',
              axis: 'LR',
              index: r * row.length + c,
              ...(boardLike
                ? {
                    variant:
                      (r + c) % 2 === 0
                        ? ('board-light' as const)
                        : ('board-dark' as const),
                  }
                : {}),
            },
            { width: cellSize, height: cellH },
          ),
        );
      });
    });
  });
  const pathCells = Array.isArray(state.path)
    ? state.path.map(coordinate).filter((item): item is [number, number] => item !== null)
    : [];
  const edges = pathCells.slice(0, -1).flatMap((cell, index) => {
    const next = pathCells[index + 1];
    if (!next) return [];
    const axis: CanvasAxis = Math.abs(next[0] - cell[0]) > Math.abs(next[1] - cell[1]) ? 'TB' : 'LR';
    return [
      edge(
        `grid-path-${index}`,
        dual ? `grid-${key}-${cell[0]}-${cell[1]}` : `grid-${cell[0]}-${cell[1]}`,
        dual ? `grid-${key}-${next[0]}-${next[1]}` : `grid-${next[0]}-${next[1]}`,
        index === pathCells.length - 2,
        axis,
      ),
    ];
  });
  if (dual && activeRow !== null && activeCol !== null) {
    const firstId = `grid-${displayed[0]![0]}-${activeRow}-${activeCol}`;
    const secondId = `grid-${displayed[1]![0]}-${activeRow}-${activeCol}`;
    if (nodes.some((item) => item.id === firstId) && nodes.some((item) => item.id === secondId)) {
      edges.push(edge('grid-sync-active', firstId, secondId, true));
    }
  }
  return finish('grid', nodes, edges);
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
        tone: sequenceTone(
          index,
          value,
          pointers,
          emphasis,
          settled,
          muted,
          scanIndex,
          toneOpts,
        ),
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

