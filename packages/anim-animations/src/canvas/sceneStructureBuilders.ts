import type { Edge } from '@xyflow/react';
import {
  appendStateNode,
  coordinate,
  edge,
  finish,
  formatValue,
  indexSet,
  isPrimitive,
  isPrimitiveArray,
  isRecord,
  node,
  pointerMap,
  scalarEntries,
  semanticMatch,
  type AlgorithmCanvasMeta,
  type AlgorithmNode,
  type AlgorithmScene,
  type CanvasAxis,
  type Primitive,
  type UnknownRecord,
} from './scenePrimitives';

export function conceptScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
): AlgorithmScene | null {
  if (!isRecord(state.p)) return null;
  const p = state.p;
  const step = typeof state.step === 'number' ? Math.max(0, Math.min(2, state.step)) : 0;
  const cells = [
    {
      id: 'concept-input',
      eyebrow: 'problem',
      label: meta.title,
      value: formatValue(p.categoryTitle ?? meta.category ?? 'algorithm'),
      detail: `#${formatValue(p.number ?? '')}`,
    },
    {
      id: 'concept-pattern',
      eyebrow: '01 · pattern',
      label: formatValue(p.pattern ?? meta.pattern ?? 'Approach', 28),
      value: 'choose the invariant',
      detail: formatValue(p.tags ?? meta.tags ?? [], 34),
    },
    {
      id: 'concept-run',
      eyebrow: '02 · run',
      label: 'Walkthrough',
      value: formatValue(p.visual ?? meta.visual ?? 'Trace the state change', 32),
      detail: 'scrub the timeline',
    },
    {
      id: 'concept-cost',
      eyebrow: '03 · cost',
      label: 'Complexity',
      value: `${formatValue(p.time ?? meta.time)} time`,
      detail: `${formatValue(p.space ?? meta.space)} space`,
    },
  ];
  const active = step + 1;
  const nodes = cells.map((cell, index) =>
    node(
      cell.id,
      { x: index * 176, y: index % 2 === 0 ? 74 : 154 },
      {
        eyebrow: cell.eyebrow,
        label: cell.label,
        value: cell.value,
        details: [cell.detail],
        tone: index === active ? 'active' : index < active ? 'good' : 'idle',
        axis: 'LR',
      },
      { width: 148, height: 98 },
    ),
  );
  const edges = nodes
    .slice(0, -1)
    .map((item, index) =>
      edge(`concept-edge-${index}`, item.id, nodes[index + 1]!.id, index + 1 === active),
    );
  return finish('concept', nodes, edges);
}

export function adjacencyScene(state: UnknownRecord): AlgorithmScene | null {
  const candidate = state.adj ?? state.graph;
  if (!Array.isArray(candidate) || candidate.length === 0 || candidate.length > 18) return null;
  if (!candidate.every((row) => Array.isArray(row))) return null;
  const activeIndex = [
    state.current,
    state.active,
    state.inspect,
    state.node,
    state.vertex,
    state.u,
  ].find((value): value is number => typeof value === 'number');
  const activeEdge = Array.isArray(state.currentEdge)
    ? state.currentEdge
    : Array.isArray(state.edge)
      ? state.edge
      : null;
  const activeSource = typeof activeEdge?.[0] === 'number' ? activeEdge[0] : null;
  const activeTarget = typeof activeEdge?.[1] === 'number' ? activeEdge[1] : null;
  const visited = indexSet(state, ['visited', 'seen', 'settled', 'mst']);
  const frontier = indexSet(state, ['frontier', 'queue', 'stack']);
  const positions = Array.isArray(state.pos)
    ? state.pos
    : Array.isArray(state.positions)
      ? state.positions
      : null;
  const radiusX = 250;
  const radiusY = 128;
  const nodes = candidate.map((row, index) => {
    const angle = (index / candidate.length) * Math.PI * 2 - Math.PI / 2;
    const rawPosition = positions?.[index];
    const fixedPosition = coordinate(rawPosition);
    const active = activeIndex === index || activeSource === index || activeTarget === index;
    return node(
      `graph-${index}`,
      fixedPosition
        ? { x: fixedPosition[0], y: fixedPosition[1] }
        : { x: 300 + Math.cos(angle) * radiusX, y: 170 + Math.sin(angle) * radiusY },
      {
        eyebrow: 'vertex',
        label: String(index),
        value: active ? 'current' : `${(row as unknown[]).length} edges`,
        tone: active
          ? 'active'
          : visited.has(index)
            ? 'good'
            : frontier.has(index)
              ? 'warn'
              : 'idle',
        pointers: active ? ['current'] : frontier.has(index) ? ['frontier'] : [],
        axis: 'LR',
        index,
      },
      { width: 74, height: 64 },
    );
  });
  const edges: Edge[] = [];
  const seen = new Set<string>();
  candidate.forEach((row, source) => {
    (row as unknown[]).forEach((rawTarget) => {
      const target =
        typeof rawTarget === 'number'
          ? rawTarget
          : Array.isArray(rawTarget) && typeof rawTarget[0] === 'number'
            ? rawTarget[0]
            : isRecord(rawTarget) &&
                typeof (rawTarget.to ?? rawTarget.v ?? rawTarget.node) === 'number'
              ? ((rawTarget.to ?? rawTarget.v ?? rawTarget.node) as number)
              : null;
      if (target === null || target < 0 || target >= candidate.length) return;
      const key = source <= target ? `${source}-${target}` : `${target}-${source}`;
      if (seen.has(key)) return;
      seen.add(key);
      const active =
        (source === activeSource && target === activeTarget) ||
        (source === activeTarget && target === activeSource) ||
        (activeEdge === null && (source === activeIndex || target === activeIndex));
      edges.push(edge(`graph-edge-${key}`, `graph-${source}`, `graph-${target}`, active));
    });
  });
  return finish('graph', nodes, edges);
}

export function frameStructureScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
  layout: Exclude<AlgorithmScene['layout'], 'concept' | 'state'>,
): AlgorithmScene {
  const axis: CanvasAxis = ['tree', 'recursion', 'grid'].includes(layout) ? 'TB' : 'LR';
  const entries = Object.entries(state)
    .filter(([key]) => key !== 'done')
    .slice(0, 8);
  const operation = node(
    'frame-operation',
    ['tree', 'recursion'].includes(layout) ? { x: 292, y: 18 } : { x: 18, y: 126 },
    {
      eyebrow: layout,
      label: moveType.toLowerCase().replace(/_/g, ' '),
      value: meta.title,
      details: [meta.pattern ?? meta.visual ?? 'frame transition'],
      tone: state.done === true ? 'good' : 'active',
      axis,
    },
    { width: 188, height: 94 },
  );
  const fieldEntries = entries.length > 0 ? entries : [['ready', 'initialize'] as const];
  const fields = fieldEntries.map(([key, value], index) => {
    const radialAngle = (index / Math.max(1, fieldEntries.length)) * Math.PI * 2;
    const position =
      layout === 'graph' || layout === 'geometry'
        ? { x: 350 + Math.cos(radialAngle) * 220, y: 150 + Math.sin(radialAngle) * 112 }
        : layout === 'grid'
          ? { x: 244 + (index % 4) * 112, y: 32 + Math.floor(index / 4) * 112 }
          : layout === 'tree' || layout === 'recursion'
            ? { x: 24 + index * 92, y: 164 + (index % 2) * 78 }
            : { x: 238 + (index % 4) * 126, y: 64 + Math.floor(index / 4) * 118 };
    const kind = Array.isArray(value) ? 'collection' : isRecord(value) ? 'object' : 'value';
    const detail = Array.isArray(value)
      ? `${value.length} items`
      : isRecord(value)
        ? `${Object.keys(value).length} fields`
        : typeof value;
    return node(
      `frame-field-${key}`,
      position,
      {
        eyebrow: kind,
        label: key,
        value: formatValue(value, 28),
        details: [detail],
        tone: index === 0 ? 'active' : 'idle',
        axis,
      },
      { width: 112, height: 78 },
    );
  });
  const edges = fields.map((field, index) =>
    edge(`frame-field-edge-${index}`, operation.id, field.id, index === 0, axis),
  );
  return finish(layout, [operation, ...fields], edges);
}

export function databaseTableScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (meta.category !== 'database' || !isRecord(state.input)) return null;
  const tables = Object.entries(state.input).filter(
    (entry): entry is [string, UnknownRecord[]] =>
      Array.isArray(entry[1]) && entry[1].every(isRecord),
  );
  if (tables.length === 0 || !Array.isArray(state.results)) return null;

  const tableNodes = tables.map(([name, rows], index) =>
    node(
      `database-table-${name}`,
      { x: 18, y: 20 + index * 112 },
      {
        eyebrow: 'source table',
        label: name,
        value: `${rows.length} row${rows.length === 1 ? '' : 's'}`,
        details: rows.slice(0, 2).map((row) => formatValue(row, 46)),
        tone: state.phase === 'source' ? 'active' : 'idle',
        axis: 'LR',
      },
      { width: 190, height: 92 },
    ),
  );
  const operation = node(
    'database-operation',
    { x: 266, y: 20 + Math.max(0, tables.length - 1) * 56 },
    {
      eyebrow: 'relational operation',
      label: moveType.toLowerCase(),
      value: meta.pattern ?? 'query',
      details: [meta.visual ?? 'Apply the query to the source tables'],
      tone: state.phase === 'result' ? 'good' : 'active',
      axis: 'LR',
    },
    { width: 194, height: 94 },
  );
  const results = state.results.filter(isRecord);
  const result = node(
    'database-result',
    { x: 520, y: operation.position.y },
    {
      eyebrow: 'query result',
      label: 'Rows returned',
      value:
        state.phase === 'result'
          ? `${results.length} row${results.length === 1 ? '' : 's'}`
          : 'pending',
      details:
        state.phase === 'result' ? results.slice(0, 2).map((row) => formatValue(row, 46)) : [],
      tone: state.phase === 'result' ? 'good' : 'idle',
      axis: 'LR',
    },
    { width: 190, height: 92 },
  );
  const edges = [
    ...tableNodes.map((table, index) =>
      edge(`database-source-${index}`, table.id, operation.id, state.phase === 'source'),
    ),
    edge('database-result-edge', operation.id, result.id, state.phase === 'result'),
  ];
  return finish('sequence', [...tableNodes, operation, result], edges);
}

interface ParsedGraphEdge {
  source: number;
  target: number;
  weight?: Primitive;
}

function parsedGraphEdge(value: unknown): ParsedGraphEdge | null {
  if (Array.isArray(value)) {
    if (typeof value[0] !== 'number' || typeof value[1] !== 'number') return null;
    return {
      source: value[0],
      target: value[1],
      ...(isPrimitive(value[2]) ? { weight: value[2] } : {}),
    };
  }
  if (!isRecord(value)) return null;
  const rawSource = value.source ?? value.from ?? value.u ?? value.a;
  const rawTarget = value.target ?? value.to ?? value.v ?? value.b;
  if (typeof rawSource !== 'number' || typeof rawTarget !== 'number') return null;
  const rawWeight = value.weight ?? value.w ?? value.cost ?? value.distance;
  return {
    source: rawSource,
    target: rawTarget,
    ...(isPrimitive(rawWeight) ? { weight: rawWeight } : {}),
  };
}

export function edgeListGraphScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
): AlgorithmScene | null {
  if (!semanticMatch(meta, ['graph', 'bfs', 'dfs', 'dijkstra', 'topological', 'course'])) {
    return null;
  }
  const rawEdges = [state.edges, state.edgeList, state.sortedEdges].find(
    (value) => Array.isArray(value) && value.length > 0,
  );
  if (!Array.isArray(rawEdges)) return null;
  const graphEdges = rawEdges
    .map(parsedGraphEdge)
    .filter((item): item is ParsedGraphEdge => item !== null);
  if (graphEdges.length === 0) return null;
  const rawLabels = Array.isArray(state.nodes)
    ? state.nodes
    : Array.isArray(state.vertices)
      ? state.vertices
      : [];
  const maxVertex = Math.max(...graphEdges.flatMap((item) => [item.source, item.target]));
  const count = Math.min(
    24,
    Math.max(
      maxVertex + 1,
      rawLabels.length,
      typeof state.n === 'number' ? state.n : 0,
      typeof state.V === 'number' ? state.V : 0,
    ),
  );
  const positions = Array.isArray(state.pos)
    ? state.pos
    : Array.isArray(state.positions)
      ? state.positions
      : [];
  const activeVertex = [state.current, state.active, state.inspect, state.node, state.u].find(
    (value): value is number => typeof value === 'number',
  );
  const rawActiveEdge = [state.currentEdge, state.edge, state.pathEdge, state.inspectEdge].find(
    (value) => parsedGraphEdge(value) !== null,
  );
  const activeEdge = parsedGraphEdge(rawActiveEdge);
  const visited = indexSet(state, ['visited', 'seen', 'settled', 'colored']);
  const frontier = indexSet(state, ['frontier', 'queue', 'stack', 'indegreeZero']);
  const nodes = Array.from({ length: count }, (_, index) => {
    const fixed = coordinate(positions[index]);
    const angle = (index / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
    const active =
      activeVertex === index || activeEdge?.source === index || activeEdge?.target === index;
    const rawLabel = rawLabels[index];
    const label = isRecord(rawLabel)
      ? (rawLabel.label ?? rawLabel.name ?? rawLabel.id ?? index)
      : (rawLabel ?? index);
    return node(
      `edge-graph-${index}`,
      fixed
        ? { x: fixed[0], y: fixed[1] }
        : { x: 286 + Math.cos(angle) * 242, y: 154 + Math.sin(angle) * 124 },
      {
        eyebrow: 'vertex',
        label: formatValue(label, 18),
        value: active ? 'current' : frontier.has(index) ? 'frontier' : 'ready',
        pointers: active ? ['active'] : frontier.has(index) ? ['frontier'] : [],
        tone: active
          ? 'active'
          : visited.has(index)
            ? 'good'
            : frontier.has(index)
              ? 'warn'
              : 'idle',
        axis: 'LR',
        index,
      },
      { width: 76, height: 66 },
    );
  });
  const edges = graphEdges.flatMap((item, index) => {
    if (item.source < 0 || item.target < 0 || item.source >= count || item.target >= count) {
      return [];
    }
    const active =
      activeEdge !== null &&
      ((activeEdge.source === item.source && activeEdge.target === item.target) ||
        (activeEdge.source === item.target && activeEdge.target === item.source));
    return [
      {
        ...edge(
          `edge-list-${index}`,
          `edge-graph-${item.source}`,
          `edge-graph-${item.target}`,
          active,
        ),
        ...(item.weight === undefined ? {} : { ariaLabel: `weight ${formatValue(item.weight)}` }),
      },
    ];
  });
  return finish('graph', nodes, edges);
}

export function linkedStructureScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (!semanticMatch(meta, ['linked-list', 'linked list', 'random-pointer', 'list-cycle'])) {
    return null;
  }
  const values = [state.nodeValues, state.values, state.list, state.vals, state.chain].find(
    (value) => isPrimitiveArray(value),
  );
  const recordNodes = [state.nodes, state.list, state.cells].find(
    (value) => Array.isArray(value) && value.length > 0 && value.every(isRecord),
  ) as UnknownRecord[] | undefined;
  const nested = [state.lists, state.chains, state.levels].find(
    (value) =>
      Array.isArray(value) && value.length > 0 && value.every((item) => isPrimitiveArray(item)),
  );
  const primitiveLanes = Object.entries(state)
    .filter(([key]) => !['next', 'random', 'visited', 'status'].includes(key))
    .filter((entry): entry is [string, Primitive[]] => isPrimitiveArray(entry[1]))
    .slice(0, 4);
  const laneValues: { key: string; values: Primitive[] }[] = Array.isArray(nested)
    ? nested.slice(0, 4).map((lane, index) => ({
        key: `list ${index + 1}`,
        values: (lane as Primitive[]).slice(0, 12),
      }))
    : primitiveLanes.map(([key, lane]) => ({ key, values: lane.slice(0, 12) }));
  if (!values && !recordNodes && laneValues.length > 0) {
    const nodes: AlgorithmNode[] = [];
    const edges: Edge[] = [];
    laneValues.forEach((lane, laneIndex) => {
      const y = 34 + laneIndex * 86;
      nodes.push(
        node(
          `list-lane-label-${laneIndex}`,
          { x: 10, y },
          {
            eyebrow: 'linked lane',
            label: lane.key,
            value: `${lane.values.length} nodes`,
            tone: laneIndex === 0 ? 'active' : 'idle',
            axis: 'LR',
          },
          { width: 96, height: 58 },
        ),
      );
      lane.values.forEach((value, index) => {
        const id = `list-lane-${laneIndex}-${index}`;
        nodes.push(
          node(
            id,
            { x: 130 + index * 76, y },
            {
              eyebrow: `node ${index}`,
              label: formatValue(value, 14),
              value: index + 1 < lane.values.length ? 'next →' : 'next null',
              tone: 'idle',
              axis: 'LR',
              index,
            },
            { width: 66, height: 58 },
          ),
        );
        edges.push(
          edge(
            `list-lane-edge-${laneIndex}-${index}`,
            index === 0 ? `list-lane-label-${laneIndex}` : `list-lane-${laneIndex}-${index - 1}`,
            id,
            laneIndex === state.currentList && index === state.current,
          ),
        );
      });
    });
    return finish('list', nodes, edges);
  }
  if (
    recordNodes &&
    recordNodes === state.cells &&
    typeof state.lenA === 'number' &&
    typeof state.junctionStart === 'number'
  ) {
    const count = recordNodes.length;
    const lenA = Math.min(count, Math.max(0, state.lenA));
    const junction = Math.min(lenA - 1, Math.max(0, state.junctionStart));
    const pointers = pointerMap(state, count);
    const resultId = typeof state.resultId === 'number' ? state.resultId : null;
    const nodes = recordNodes.map((item, index) => {
      const shared = index >= junction && index < lenA;
      const bOnly = index >= lenA;
      const x = shared
        ? 250 + (index - junction) * 92
        : bOnly
          ? 34 + (index - lenA) * 92
          : 34 + index * 92;
      const y = shared ? 142 : bOnly ? 248 : 38;
      return node(
        `linked-${index}`,
        { x, y },
        {
          eyebrow: shared ? 'shared tail' : bOnly ? 'list B' : 'list A',
          label: formatValue(item.val ?? item.value ?? item.id ?? index, 16),
          value: `node ${formatValue(item.id ?? index, 12)}`,
          pointers: pointers.get(index) ?? [],
          tone:
            resultId === index ? 'good' : pointers.has(index) ? 'active' : shared ? 'good' : 'idle',
          axis: 'LR',
          index,
        },
        { width: 76, height: 64 },
      );
    });
    const edges: Edge[] = [];
    for (let index = 0; index < lenA - 1; index += 1) {
      edges.push(
        edge(
          `intersection-a-${index}`,
          `linked-${index}`,
          `linked-${index + 1}`,
          pointers.has(index),
        ),
      );
    }
    for (let index = lenA; index < count; index += 1) {
      const target = index + 1 < count ? index + 1 : junction;
      edges.push(
        edge(`intersection-b-${index}`, `linked-${index}`, `linked-${target}`, pointers.has(index)),
      );
    }
    return finish('list', nodes, edges);
  }
  const count = Array.isArray(values) ? values.length : (recordNodes?.length ?? 0);
  if (count === 0 || count > 28) return null;
  const labels = Array.from({ length: count }, (_, index) => {
    if (Array.isArray(values)) return values[index];
    const item = recordNodes?.[index];
    return item?.key === undefined
      ? (item?.value ?? item?.val ?? item?.label ?? index)
      : `${formatValue(item.key, 8)}:${formatValue(item.val ?? item.value, 8)}`;
  });
  const nextValues = Array.isArray(state.next)
    ? state.next
    : recordNodes
      ? recordNodes.map((item) => item.next ?? item.nextIndex)
      : Array.from({ length: count }, (_, index) => (index + 1 < count ? index + 1 : null));
  const randomValues = Array.isArray(state.random)
    ? state.random
    : recordNodes
      ? recordNodes.map((item) => item.random ?? item.randomIndex)
      : [];
  const pointers = pointerMap(state, count);
  const chainIds = Array.isArray(state.chainIds) ? state.chainIds : [];
  const positionalPointers = [
    'curPos',
    'prevPos',
    'groupPrev',
    'kth',
    'start',
    'end',
    'slowPos',
    'fastPos',
  ];
  positionalPointers.forEach((key) => {
    const position = state[key];
    if (typeof position !== 'number') return;
    const id = typeof chainIds[position] === 'number' ? chainIds[position] : position;
    if (typeof id !== 'number' || id < 0 || id >= count) return;
    pointers.set(id, [...(pointers.get(id) ?? []), key.replace(/Pos$/, '')]);
  });
  const columns = Math.min(9, count);
  const nodes = labels.map((label, index) =>
    node(
      `linked-${index}`,
      { x: (index % columns) * 84, y: Math.floor(index / columns) * 118 + 76 },
      {
        eyebrow: `node ${index}`,
        label: formatValue(label, 16),
        value: `next ${formatValue(nextValues[index], 10)}`,
        details:
          randomValues[index] === undefined
            ? []
            : [`random  ${formatValue(randomValues[index], 12)}`],
        pointers: pointers.get(index) ?? [],
        tone:
          pointers.has(index) || recordNodes?.[index]?.key === state.touched
            ? 'active'
            : recordNodes?.[index]?.key === state.evicted
              ? 'warn'
              : 'idle',
        axis: 'LR',
        index,
      },
      { width: 72, height: randomValues[index] === undefined ? 66 : 82 },
    ),
  );
  nodes.push(
    node(
      'linked-null',
      { x: columns * 84 + 12, y: 76 },
      {
        eyebrow: 'terminator',
        label: 'null',
        value: 'end',
        tone: 'muted',
        axis: 'LR',
      },
      { width: 66, height: 58 },
    ),
  );
  const edges: Edge[] = [];
  nextValues.forEach((target, index) => {
    const numericTarget = typeof target === 'number' ? target : null;
    const targetId =
      numericTarget !== null && numericTarget >= 0 && numericTarget < count
        ? `linked-${numericTarget}`
        : 'linked-null';
    edges.push(
      edge(
        `linked-next-${index}`,
        `linked-${index}`,
        targetId,
        pointers.has(index) || (numericTarget !== null && pointers.has(numericTarget)),
      ),
    );
  });
  randomValues.forEach((target, index) => {
    if (typeof target !== 'number' || target < 0 || target >= count) return;
    edges.push({
      ...edge(`linked-random-${index}`, `linked-${index}`, `linked-${target}`, false),
      className: 'algorithm-canvas-edge is-random',
    });
  });
  const childValues = Array.isArray(state.child) ? state.child : [];
  childValues.forEach((target, index) => {
    if (typeof target !== 'number' || target < 0 || target >= count) return;
    edges.push({
      ...edge(`linked-child-${index}`, `linked-${index}`, `linked-${target}`, false),
      className: 'algorithm-canvas-edge is-child',
    });
  });
  const cloneNext = Array.isArray(state.cloneNext) ? state.cloneNext : [];
  const cloneRandom = Array.isArray(state.cloneRandom) ? state.cloneRandom : [];
  const cloned = Array.isArray(state.cloned) ? state.cloned : [];
  if (cloneNext.length > 0 || cloneRandom.length > 0) {
    labels.forEach((label, index) => {
      if (cloned[index] !== true && state.done !== true) return;
      nodes.push(
        node(
          `linked-clone-${index}`,
          { x: (index % columns) * 84, y: 302 + Math.floor(index / columns) * 102 },
          {
            eyebrow: `clone ${index}`,
            label: formatValue(label, 16),
            value: 'copied node',
            pointers: state.cur === index ? ['clone'] : [],
            tone: state.cur === index ? 'active' : 'good',
            axis: 'LR',
            index,
          },
          { width: 72, height: 66 },
        ),
      );
      edges.push(
        edge(`linked-clone-sync-${index}`, `linked-${index}`, `linked-clone-${index}`, false, 'TB'),
      );
    });
    const nodeIds = new Set(nodes.map((item) => item.id));
    cloneNext.forEach((target, index) => {
      if (
        typeof target !== 'number' ||
        !nodeIds.has(`linked-clone-${index}`) ||
        !nodeIds.has(`linked-clone-${target}`)
      ) {
        return;
      }
      edges.push(
        edge(
          `linked-clone-next-${index}`,
          `linked-clone-${index}`,
          `linked-clone-${target}`,
          state.cur === index,
        ),
      );
    });
    cloneRandom.forEach((target, index) => {
      if (
        typeof target !== 'number' ||
        !nodeIds.has(`linked-clone-${index}`) ||
        !nodeIds.has(`linked-clone-${target}`)
      ) {
        return;
      }
      edges.push({
        ...edge(
          `linked-clone-random-${index}`,
          `linked-clone-${index}`,
          `linked-clone-${target}`,
          state.cur === index,
        ),
        className: 'algorithm-canvas-edge is-random',
      });
    });
  }
  const summary = node(
    'linked-state',
    { x: 520, y: 196 },
    {
      eyebrow: 'pointer operation',
      label: moveType.toLowerCase().replace(/_/g, ' '),
      value: scalarEntries(state)
        .slice(0, 3)
        .map(([key, value]) => `${key}=${formatValue(value, 10)}`)
        .join(' · '),
      details: scalarEntries(state)
        .slice(3, 7)
        .map(([key, value]) => `${key}  ${formatValue(value, 14)}`),
      tone: state.done === true ? 'good' : 'active',
      axis: 'LR',
    },
    { width: 236, height: 94 },
  );
  nodes.push(summary);
  return finish('list', nodes, edges);
}

export function recursionScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
  moveType: string,
): AlgorithmScene | null {
  if (
    !semanticMatch(meta, [
      'backtracking',
      'recursion',
      'subsets',
      'permut',
      'combination',
      'parentheses',
      'decode numbers',
      'cartesian product',
      'unique concatenation',
    ])
  ) {
    return null;
  }
  const decisionTrail = Array.isArray(state.decisionTrail)
    ? state.decisionTrail.filter(isRecord).slice(-28)
    : [];
  if (decisionTrail.length > 0) {
    const rows = new Map<number, number>();
    const nodes = decisionTrail.map((item, index) => {
      const depth =
        typeof item.depth === 'number' && Number.isInteger(item.depth) ? item.depth : index;
      const slot = rows.get(depth) ?? 0;
      rows.set(depth, slot + 1);
      const rawId = item.id ?? index;
      const status = typeof item.status === 'string' ? item.status : 'visited';
      return node(
        `decision-${String(rawId)}`,
        { x: 24 + slot * 148, y: 22 + depth * 82 },
        {
          eyebrow: `depth ${depth}`,
          label: formatValue(item.label ?? item.choice ?? rawId, 20),
          value: status,
          details: item.value === undefined ? [] : [formatValue(item.value, 24)],
          pointers: ['active', 'trying'].includes(status) ? ['current'] : [],
          tone: ['accepted', 'solution', 'complete'].includes(status)
            ? 'good'
            : ['rejected', 'backtracked', 'failed'].includes(status)
              ? 'warn'
              : ['active', 'trying'].includes(status)
                ? 'active'
                : 'idle',
          axis: 'TB',
          index,
        },
        { width: 128, height: 66 },
      );
    });
    const ids = new Set(nodes.map((item) => item.id));
    const edges = decisionTrail.flatMap((item, index) => {
      const parentId = item.parentId ?? item.parent;
      if (parentId === undefined || parentId === null) return [];
      const source = `decision-${String(parentId)}`;
      const target = nodes[index]!.id;
      if (!ids.has(source)) return [];
      const status = typeof item.status === 'string' ? item.status : '';
      return [
        edge(`decision-edge-${index}`, source, target, ['active', 'trying'].includes(status), 'TB'),
      ];
    });
    return finish('recursion', nodes, edges);
  }
  const branchValue = [
    state.path,
    state.currentPath,
    state.combo,
    state.combination,
    state.subset,
    state.parts,
    state.tokens,
    state.stack,
    state.built,
    state.buffer,
    state.expression,
    state.prefix,
  ].find((value) => (typeof value === 'string' ? value.length > 0 : isPrimitiveArray(value)));
  const branch =
    typeof branchValue === 'string'
      ? [...branchValue]
      : Array.isArray(branchValue)
        ? branchValue.slice(0, 12)
        : [];
  const rawChoices = [state.choices, state.candidates, state.options, state.remaining].find(
    (value) => isPrimitiveArray(value),
  );
  const choices = Array.isArray(rawChoices) ? rawChoices.slice(0, 8) : [];
  const activeChoice = state.choice ?? state.candidate ?? state.char ?? state.current;
  const nodes: AlgorithmNode[] = [
    node(
      'recursion-root',
      { x: 292, y: 18 },
      {
        eyebrow: 'search root',
        label: meta.title,
        value: 'choose · recurse · undo',
        tone: branch.length === 0 ? 'active' : 'good',
        axis: 'TB',
      },
      { width: 168, height: 72 },
    ),
  ];
  const edges: Edge[] = [];
  let parent = 'recursion-root';
  branch.forEach((value, depth) => {
    const id = `recursion-depth-${depth}`;
    nodes.push(
      node(
        id,
        { x: 304 + (depth % 2 === 0 ? -34 : 34), y: 112 + depth * 70 },
        {
          eyebrow: `depth ${depth + 1}`,
          label: formatValue(value, 18),
          value: depth === branch.length - 1 ? 'current choice' : 'committed',
          pointers: depth === branch.length - 1 ? ['active'] : [],
          tone: depth === branch.length - 1 ? 'active' : 'good',
          axis: 'TB',
          index: depth,
        },
        { width: 132, height: 58 },
      ),
    );
    edges.push(edge(`recursion-branch-${depth}`, parent, id, depth === branch.length - 1, 'TB'));
    parent = id;
  });
  const choiceY = Math.min(318, 126 + branch.length * 70);
  choices.forEach((value, index) => {
    const id = `recursion-choice-${index}`;
    const active = activeChoice === value || activeChoice === index;
    nodes.push(
      node(
        id,
        { x: 20 + index * 82, y: choiceY },
        {
          eyebrow: 'next choice',
          label: formatValue(value, 14),
          value: active ? 'trying' : 'option',
          pointers: active ? ['try'] : [],
          tone: active ? 'active' : 'idle',
          axis: 'TB',
          index,
        },
        { width: 72, height: 58 },
      ),
    );
    edges.push(edge(`recursion-choice-edge-${index}`, parent, id, active, 'TB'));
  });
  const results = [state.results, state.solutions, state.output].find((value) =>
    Array.isArray(value),
  );
  nodes.push(
    node(
      'recursion-state',
      { x: 566, y: 70 },
      {
        eyebrow: 'branch state',
        label: moveType.toLowerCase().replace(/_/g, ' '),
        value: `${branch.length} deep`,
        details: [
          `${Array.isArray(results) ? results.length : 0} results`,
          activeChoice === undefined
            ? 'select a branch'
            : `choice ${formatValue(activeChoice, 14)}`,
        ],
        tone:
          state.done === true
            ? 'good'
            : /reject|undo|backtrack|fail/i.test(moveType)
              ? 'warn'
              : 'active',
        axis: 'LR',
      },
      { width: 168, height: 98 },
    ),
  );
  edges.push(edge('recursion-state-edge', parent, 'recursion-state', true));
  return finish('recursion', nodes, edges);
}

function childIndices(value: UnknownRecord): number[] {
  const out: number[] = [];
  const add = (candidate: unknown) => {
    if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 0) {
      out.push(candidate);
    }
  };
  add(value.left);
  add(value.right);
  add(value.child);
  const children = value.children ?? value.next;
  if (Array.isArray(children)) children.forEach(add);
  if (isRecord(children)) Object.values(children).forEach(add);
  return [...new Set(out)];
}

export function recordTreeScene(
  meta: AlgorithmCanvasMeta,
  state: UnknownRecord,
): AlgorithmScene | null {
  if (!semanticMatch(meta, ['tree', 'trie', 'nary', 'n-ary', 'bst'])) return null;
  if (!Array.isArray(state.nodes) || state.nodes.length === 0 || !state.nodes.every(isRecord)) {
    return null;
  }
  const records = state.nodes.slice(0, 32) as UnknownRecord[];
  const children = records.map(childIndices);
  if (!children.some((items) => items.length > 0)) return null;
  const root =
    typeof state.root === 'number' && state.root >= 0 && state.root < records.length
      ? state.root
      : 0;
  const depths = new Map<number, number>([[root, 0]]);
  const queue = [root];
  let maxDepth = 1;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head]!;
    const depth = depths.get(current) ?? 0;
    children[current]?.forEach((child) => {
      if (child < 0 || child >= records.length || depths.has(child)) return;
      depths.set(child, depth + 1);
      maxDepth = Math.max(maxDepth, depth + 1);
      queue.push(child);
    });
  }
  // Each unreachable record sits one level below the deepest so far, as before.
  records.forEach((_, index) => {
    if (depths.has(index)) return;
    maxDepth += 1;
    depths.set(index, maxDepth);
  });
  const levels = new Map<number, number[]>();
  const slots = new Map<number, number>();
  depths.forEach((depth, index) => {
    let level = levels.get(depth);
    if (!level) levels.set(depth, (level = []));
    slots.set(index, level.length);
    level.push(index);
  });
  const active = [state.active, state.current, state.node, state.highlight].find(
    (value): value is number => typeof value === 'number',
  );
  const visited = indexSet(state, ['visited', 'path', 'output', 'result']);
  const nodes = records.map((record, index) => {
    const depth = depths.get(index) ?? 0;
    const level = levels.get(depth) ?? [index];
    const slot = slots.get(index) ?? 0;
    const label = record.label ?? record.value ?? record.val ?? record.char ?? record.key ?? index;
    const terminal = record.isEnd === true || record.terminal === true || record.end === true;
    return node(
      `record-tree-${index}`,
      { x: 18 + ((slot + 0.5) / level.length) * 650, y: 18 + depth * 84 },
      {
        eyebrow: terminal ? 'word end' : `depth ${depth}`,
        label: formatValue(label, 16),
        value: terminal ? 'terminal' : `${children[index]?.length ?? 0} children`,
        pointers: active === index ? ['active'] : [],
        tone:
          active === index ? 'active' : visited.has(index) ? 'good' : terminal ? 'warn' : 'idle',
        axis: 'TB',
        index,
      },
      { width: 76, height: 64 },
    );
  });
  const edges = children.flatMap((items, source) =>
    items.flatMap((target) =>
      target >= 0 && target < records.length
        ? [
            edge(
              `record-tree-edge-${source}-${target}`,
              `record-tree-${source}`,
              `record-tree-${target}`,
              active === source || active === target,
              'TB',
            ),
          ]
        : [],
    ),
  );
  return finish('tree', nodes, edges);
}

export function objectGraphScene(state: UnknownRecord, moveType: string): AlgorithmScene | null {
  const rootEntry = [
    'root',
    'tree',
    'head',
    'filesystem',
    'store',
    'map',
    'counts',
    'freq',
    'cache',
    'buckets',
    'dict',
  ]
    .map((key) => [key, state[key]] as const)
    .find(([, value]) => isRecord(value));
  if (!rootEntry || !isRecord(rootEntry[1])) return null;
  const mapRoot = ['map', 'counts', 'freq', 'cache', 'buckets', 'dict', 'store'].includes(
    rootEntry[0],
  );

  const queue: {
    id: string;
    label: string;
    value: UnknownRecord;
    depth: number;
    parent?: string;
  }[] = [{ id: 'object-root', label: rootEntry[0], value: rootEntry[1], depth: 0 }];
  const seen = new WeakSet<object>();
  const rows = new Map<number, number>();
  const nodes: AlgorithmNode[] = [];
  const edges: Edge[] = [];

  while (queue.length > 0 && nodes.length < 28) {
    const current = queue.shift()!;
    if (seen.has(current.value)) continue;
    seen.add(current.value);
    const slot = rows.get(current.depth) ?? 0;
    rows.set(current.depth, slot + 1);
    const display =
      current.value.label ?? current.value.name ?? current.value.value ?? current.label;
    const details = Object.entries(current.value)
      .filter(([, value]) => isPrimitive(value))
      .slice(0, 3)
      .map(([key, value]) => `${key}  ${formatValue(value, 18)}`);
    nodes.push(
      node(
        current.id,
        { x: slot * 176, y: current.depth * 112 },
        {
          eyebrow: current.depth === 0 ? 'root' : 'node',
          label: formatValue(display, 24),
          value: details[0] ?? 'object',
          details: details.slice(1),
          tone: 'idle',
          axis: 'TB',
        },
        { width: 148, height: 84 },
      ),
    );
    if (current.parent) {
      edges.push(
        edge(
          `object-edge-${current.parent}-${current.id}`,
          current.parent,
          current.id,
          false,
          'TB',
        ),
      );
    }
    for (const [key, value] of Object.entries(current.value)) {
      if (isRecord(value)) {
        queue.push({
          id: `${current.id}-${key}`,
          label: key,
          value,
          depth: current.depth + 1,
          parent: current.id,
        });
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => {
          if (!isRecord(item)) return;
          queue.push({
            id: `${current.id}-${key}-${index}`,
            label: `${key}[${index}]`,
            value: item,
            depth: current.depth + 1,
            parent: current.id,
          });
        });
      } else if (mapRoot && current.depth === 0 && isPrimitive(value)) {
        queue.push({
          id: `${current.id}-${key}`,
          label: key,
          value: { label: key, value },
          depth: 1,
          parent: current.id,
        });
      }
    }
  }
  return nodes.length > 1 ? appendStateNode(finish('tree', nodes, edges), state, moveType) : null;
}
