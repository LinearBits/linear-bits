import type { Edge } from '@xyflow/react';
import {
  appendStateNode,
  coordinate,
  coordinateSet,
  edge,
  finish,
  formatValue,
  isPrimitive,
  isPrimitiveArray,
  isRecord,
  node,
  scalarEntries,
  semanticMatch,
  type AlgorithmCanvasMeta,
  type AlgorithmNode,
  type AlgorithmScene,
  type CanvasAxis,
  type Primitive,
  type UnknownRecord,
} from './scenePrimitives';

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
  const active = [state.i, state.j, state.index, state.current, state.day, state.step].find(
    (value): value is number => typeof value === 'number',
  );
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
        (row) => Array.isArray(row) && row.length > 0 && row.length <= 12 && row.every(isPrimitive),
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
                    variant: (r + c) % 2 === 0 ? ('board-light' as const) : ('board-dark' as const),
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
    const axis: CanvasAxis =
      Math.abs(next[0] - cell[0]) > Math.abs(next[1] - cell[1]) ? 'TB' : 'LR';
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
