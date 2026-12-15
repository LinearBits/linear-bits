/** Input-shape readers shared by the Go, Python, and Java harnesses. */

export function goInputRecord(input: unknown): Record<string, unknown> {
  return input != null && typeof input === 'object' && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

export function goRecordValue(record: Record<string, unknown>, name: string): unknown {
  return Object.entries(record).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
}

function goAdjacencyEdges(value: unknown, shift = 0): number[][] {
  if (!Array.isArray(value)) return [];
  const edges: number[][] = [];
  const seen = new Set<string>();
  value.forEach((neighbors, from) => {
    if (!Array.isArray(neighbors)) return;
    neighbors.forEach((rawTo) => {
      const to = Number(rawTo);
      if (!Number.isInteger(to)) return;
      const key = from < to ? `${from}:${to}` : `${to}:${from}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push([from + shift, to + shift]);
    });
  });
  return edges;
}

function directedAdjacencyEdges(value: unknown, shift = 0): number[][] {
  if (!Array.isArray(value)) return [];
  const edges: number[][] = [];
  const seen = new Set<string>();
  value.forEach((neighbors, from) => {
    if (!Array.isArray(neighbors)) return;
    neighbors.forEach((rawTo) => {
      const to = Number(rawTo);
      if (!Number.isInteger(to)) return;
      const key = `${from}:${to}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push([from + shift, to + shift]);
    });
  });
  return edges;
}

/**
 * Graph problems whose statement numbers nodes 1..n (the classic BFS Shortest
 * Reach). Their samples store 0-based adjacency, so the harness shifts edges and
 * the start node by one. Decided by problem, never by sniffing the learner's
 * source: a correct solution that happens not to contain a given guard must
 * still receive the input its statement promises.
 */
const ONE_INDEXED_GRAPH_PROBLEMS = new Set(['imp-0-01-bfs-shortest-reach', 'bfs-shortest-reach']);

export function runnerOneIndexedGraph(slug: string | undefined, callableName: string): boolean {
  return (
    callableName.toLowerCase() === 'bfs' &&
    ONE_INDEXED_GRAPH_PROBLEMS.has(slug?.trim().toLowerCase() ?? '')
  );
}

export function runnerAdjacencyEdges(
  value: unknown,
  parameterName: string,
  slug: string | undefined,
  shift = 0,
): number[][] {
  const problem = slug?.trim().toLowerCase() ?? '';
  if (
    parameterName.toLowerCase() === 'prerequisites' &&
    (problem === 'course-schedule' || problem === 'imp-20-course-schedule')
  ) {
    return directedAdjacencyEdges(value, shift).map(([before, after]) => [after!, before!]);
  }
  return goAdjacencyEdges(value, shift);
}

/**
 * Operation transcripts synthesized from design-problem sample inputs whose
 * shape describes a call sequence without using the `ops` convention — e.g.
 * parking's `cars` array is really one `addCar` call per element. Keyed by
 * problem slug because the method the sequence drives is a per-problem fact;
 * guessing it from key names is how a judge starts calling the wrong method.
 * The synthesized records feed the Go/Python/Java operation drivers, so
 * argument binding, void detection, and output collection stay shared. Every
 * entry returns null when the input is not the shape it was written for, so an
 * edited sample falls back to the default (usually failing loudly) instead of
 * being driven with misread arguments.
 */
const OPS_SYNTHESIZERS: Readonly<
  Record<string, (record: Record<string, unknown>) => unknown[] | null>
> = {
  'prep-design-design-parking-system': (record) =>
    Array.isArray(record.cars)
      ? record.cars.map((car) => ({ kind: 'addCar', carType: car }))
      : null,
  'prep-design-design-tic-tac-toe': (record) =>
    Array.isArray(record.moves)
      ? record.moves.map((move) =>
          move != null && typeof move === 'object' ? { kind: 'move', ...move } : null,
        )
      : null,
  'prep-design-my-calendar-i': (record) =>
    Array.isArray(record.books)
      ? record.books.map((book) =>
          Array.isArray(book) ? { kind: 'book', start: book[0], end: book[1] } : null,
        )
      : null,
  'prep-stacks-queues-find-moving-average-in-sliding': (record) =>
    Array.isArray(record.stream)
      ? record.stream.map((value) => ({ kind: 'next', val: value }))
      : null,
  'prep-design-logger-rate-limiter': (record) =>
    Array.isArray(record.ops)
      ? record.ops.map((operation) =>
          operation != null && typeof operation === 'object'
            ? { kind: 'shouldPrintMessage', ...operation }
            : null,
        )
      : null,
  'prep-design-rle-iterator': (record) =>
    Array.isArray(record.calls) ? record.calls.map((count) => ({ kind: 'next', n: count })) : null,
  'prep-design-log-analyzer': (record) =>
    Array.isArray(record.lines)
      ? [...record.lines.map((line) => ({ kind: 'ingest', line })), { kind: 'report' }]
      : null,
  'prep-design-random-pick-index': (record) =>
    Array.isArray(record.draws)
      ? record.draws.map(() => ({ kind: 'pick', target: record.target }))
      : null,
  'prep-design-random-pick-with-weight': (record) =>
    Array.isArray(record.targets) ? record.targets.map(() => ({ kind: 'pickIndex' })) : null,
  'prep-design-find-median-from-data-stream': (record) =>
    Array.isArray(record.nums)
      ? record.nums.flatMap((value) => [{ kind: 'addNum', num: value }, { kind: 'findMedian' }])
      : null,
  'prep-trees-binary-search-tree-iterator': (record) => drainIteratorOps(record),
  'prep-streams-io-binary-tree-in-order-iterator': (record) => drainIteratorOps(record),
  // The Go references return stream-consumer closures; the Python ports are
  // classes with an `add` method. Feeding one add per stream element produces
  // the same per-element output series on both sides.
  'prep-streams-io-find-kth-largest-in-stream': (record) =>
    Array.isArray(record.stream)
      ? record.stream.map((value) => ({ kind: 'add', val: value }))
      : null,
  'prep-streams-io-find-median-in-stream': (record) =>
    Array.isArray(record.nums) ? record.nums.map((value) => ({ kind: 'add', val: value })) : null,
  // Wall-clock dependent (shape-only comparator): consume only the immediately
  // available burst so a sample never waits on real time or runner scheduling.
  'prep-streams-io-rate-limiter-iterator': (record) => {
    if (!Array.isArray(record.source)) return null;
    const burst = Math.max(0, Math.floor(Number(record.burst) || 0));
    return record.source.slice(0, burst).map(() => ({ kind: 'next' }));
  },
};

/** One `next` call per non-null tree value: drains the iterator it was built on. */
function drainIteratorOps(record: Record<string, unknown>): unknown[] | null {
  if (!Array.isArray(record.tree)) return null;
  return record.tree.filter((value) => value != null).map(() => ({ kind: 'next' }));
}

/**
 * Stdin-style payload for reader/writer solver entry points (stream-shaped
 * references like `Solve...(r io.Reader, w io.Writer)`): a header line with `n`
 * and the op count, then one space-joined row per array-form operation. The Go
 * and Python harnesses must feed byte-identical payloads or the transcript
 * outputs diverge.
 */
export function ioSolverPayload(record: Record<string, unknown>): string {
  const operations = Array.isArray(record.ops) ? record.ops : [];
  const rows = operations
    .map((operation) => (Array.isArray(operation) ? operation.join(' ') : ''))
    .join('\n');
  return `${Number(record.n) || 0} ${operations.length}\n${rows}\n`;
}

export function synthesizedOps(
  slug: string | undefined,
  record: Record<string, unknown>,
): unknown[] | null {
  const synthesize = slug ? OPS_SYNTHESIZERS[slug] : undefined;
  const operations = synthesize ? synthesize(record) : null;
  if (!operations || operations.some((operation) => operation == null)) return null;
  return operations;
}

export function goWeightedAdjacency(
  record: Record<string, unknown>,
): Array<Array<Record<string, number>>> {
  const edges = Array.isArray(record.edges) ? record.edges : [];
  const inferred = edges.reduce((largest, edge) => {
    if (!Array.isArray(edge)) return largest;
    return Math.max(largest, Number(edge[0]) || 0, Number(edge[1]) || 0);
  }, -1);
  const count = Number(record.n) || inferred + 1;
  const adjacency = Array.from(
    { length: Math.max(0, count) },
    () => [] as Array<Record<string, number>>,
  );
  edges.forEach((edge) => {
    if (!Array.isArray(edge)) return;
    const from = Number(edge[0]);
    const to = Number(edge[1]);
    const weight = Number(edge[2]);
    if (!adjacency[from] || !adjacency[to]) return;
    adjacency[from].push({ Next: to, Weight: weight });
    adjacency[to].push({ Next: from, Weight: weight });
  });
  return adjacency;
}
