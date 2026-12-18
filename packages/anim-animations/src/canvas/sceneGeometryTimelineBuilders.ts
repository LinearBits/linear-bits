import type { Edge } from '@xyflow/react';
import {
  appendStateNode,
  compactLane,
  coordinate,
  edge,
  finish,
  formatValue,
  indexSet,
  isPrimitiveArray,
  isRecord,
  node,
  semanticMatch,
  type AlgorithmCanvasMeta,
  type AlgorithmNode,
  type AlgorithmScene,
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
  ].find((value) => Array.isArray(value) && value.length > 0);
  const singleton = [state.meeting, state.x].find(
    (value) =>
      (Array.isArray(value) &&
        value.length >= 2 &&
        typeof value[0] === 'number' &&
        typeof value[1] === 'number') ||
      (isRecord(value) &&
        typeof (value.start ?? value.s) === 'number' &&
        typeof (value.end ?? value.e) === 'number'),
  );
  const rawIntervals = Array.isArray(collection)
    ? collection
    : singleton === undefined
      ? null
      : [singleton];
  if (!Array.isArray(rawIntervals)) return null;
  const intervals = rawIntervals
    .flatMap<{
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
    })
    .slice(0, 18);
  if (intervals.length === 0) return null;
  const min = Math.min(...intervals.map((item) => item.start));
  const max = Math.max(...intervals.map((item) => item.end));
  const span = Math.max(1, max - min);
  const lanes: number[] = [];
  const accepted = indexSet(state, ['accepted', 'chosen', 'selected']);
  const rejected = indexSet(state, ['rejected', 'removed']);
  const current = [state.cur, state.current, state.i, state.index].find(
    (value): value is number => typeof value === 'number',
  );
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

export function polarAngleScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  if (
    !isPrimitiveArray(state.angles) ||
    !state.angles.every((value) => typeof value === 'number')
  ) {
    return null;
  }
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
  if (
    !rxA ||
    !rxB ||
    !ryA ||
    !ryB ||
    ![rxA, rxB, ryA, ryB].every(
      (lane) => lane.length >= 2 && lane.slice(0, 2).every((value) => typeof value === 'number'),
    )
  ) {
    return null;
  }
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
        details: [
          state.axis === null || state.axis === undefined
            ? 'compare projections'
            : `${formatValue(state.axis)} axis`,
        ],
        tone: item.tone,
        axis: 'LR',
      },
      {
        width: Math.max(118, ((right - left) / Math.max(1, maxX - minX)) * 420),
        height: Math.max(72, ((top - bottom) / Math.max(1, maxY - minY)) * 190),
      },
    );
  });
  return appendStateNode(
    finish('geometry', nodes, [edge('rectangle-overlap', 'rectangle-a', 'rectangle-b', true)]),
    state,
    moveType,
  );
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
  const edges = nodes
    .slice(0, -1)
    .map((item, index) =>
      edge(`skyline-edge-${index}`, item.id, nodes[index + 1]!.id, current === index + 1),
    );
  return appendStateNode(finish('timeline', nodes, edges), state, moveType);
}

export function taskScheduleScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  if (!isPrimitiveArray(state.tasks) || !state.tasks.every((value) => typeof value === 'string')) {
    return null;
  }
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
  const edges: Edge[] = nodes
    .slice(0, -1)
    .map((item, index) =>
      edge(`task-edge-${index}`, item.id, nodes[index + 1]!.id, current === index + 1),
    );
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
    if (first >= 0) {
      edges.push(edge(`task-frequency-edge-${task}`, `task-${first}`, id, current === first, 'TB'));
    }
  });
  return appendStateNode(finish('grid', nodes, edges), state, moveType);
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
  ].find((value) => Array.isArray(value) && value.length > 0);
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
  const active = [state.current, state.i, state.index, state.closest].find(
    (value): value is number => typeof value === 'number',
  );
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
