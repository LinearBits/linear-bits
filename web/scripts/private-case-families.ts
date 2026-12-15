import type { RunnerJsonValue } from '@/core/types';

export type PrivateCaseFamily =
  | 'alphabet-shift'
  | 'alphabet-mirror'
  | 'digit-mutation'
  | 'graph-label-rotation'
  | 'interval-translation'
  | 'matrix-row-rotation'
  | 'matrix-transpose'
  | 'node-value-scale'
  | 'numeric-scale'
  | 'operation-replay'
  | 'parentheses-mirror'
  | 'relational-key-translation'
  | 'scalar-step'
  | 'sequence-rotation'
  | 'tree-value-scale';

export interface PrivateCaseSample {
  id: string;
  value: RunnerJsonValue;
}

export interface PrivateCaseCandidate {
  family: PrivateCaseFamily;
  from: string;
  input: RunnerJsonValue;
  legality: string;
}

export type PrivateCaseDerivation =
  { ok: true; candidate: PrivateCaseCandidate } | { ok: false; reason: string };

type JsonRecord = Record<string, RunnerJsonValue>;

const GRAPH_IDS = new Set([
  'imp-0-08-topological-sort-with-dfs',
  'imp-20-course-schedule',
  'imp-6-find-shortest-path-with-dijkstra-s',
  'imp-0-01-bfs-shortest-reach',
  'imp-0-02-clone-graph',
  'imp-0-03-find-shortest-path-with-bfs',
  'imp-0-05-has-path-from-source-to-destination',
  'imp-0-06-print-all-paths-from-source-to-destination',
  'imp-17-maximal-network-rank',
  'imp-18-number-of-good-paths',
  'imp-19-maximum-score-of-a-node-sequence',
  'imp-22-find-degree-of-vertex',
  'imp-23-detect-cycle',
  'imp-25-critical-connections-in-a-network',
  'imp-7-is-graph-bipartite',
]);

const DATABASE_INTERVIEW_IDS = new Set([
  'prep-database-customer-order-counts',
  'prep-database-customers-above-average-spend',
  'prep-database-customers-without-orders',
  'prep-database-duplicate-active-emails',
  'prep-database-employee-department-roster',
  'prep-database-latest-order-per-customer',
  'prep-database-managers-with-two-reports',
  'prep-database-monthly-payment-totals',
  'prep-database-reporting-hierarchy-depth',
  'prep-database-second-highest-distinct-salary',
]);

const TREE_SUM_TARGET_IDS = new Set(['prep-trees-path-sum-to-k']);

const DOMAIN_CONSTRAINED_SEQUENCE_IDS = new Set([
  'imp-52-missing-number',
  'imp-72-maximum-and-sum-of-array',
  'prep-arrays-find-duplicate-and-missing',
  'prep-arrays-find-duplicate-number',
  'prep-linked-lists-add-two-numbers',
  'prep-math-find-missing-number',
  'prep-math-find-single-number',
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
]);

const PARENTHESES_IDS = new Set([
  'imp-3-remove-invalid-parentheses',
  'imp-34-generate-parentheses',
  'imp-69-longest-valid-parentheses',
  'prep-stacks-queues-validate-parentheses',
  'prep-strings-minimum-add-to-make-parentheses-valid',
]);

const RESTRICTED_ALPHABET_IDS = new Set([
  'imp-75-minimum-deletions-to-make-string-balanced',
  'prep-strings-swap-adjacent-in-lr-string',
]);

const DIGIT_INPUT_IDS = new Set([
  'imp-30-decode-numbers',
  'imp-31-expression-add-operators',
  'imp-36-letter-combinations-of-a-phone-number',
  'imp-39-different-ways-to-add-parentheses',
  'imp-40-restore-ip-addresses',
  'imp-78-decode-ways',
  'prep-design-design-an-expression-tree-with-evaluate-function',
  'prep-math-add-binary',
  'prep-math-add-two-big-string-numbers',
  'prep-math-basic-calculator-ii',
  'prep-math-convert-string-to-integer',
  'prep-math-is-strobogrammatic-number',
  'prep-math-multiply-string-numbers',
  'prep-math-multiply-strings',
  'prep-stacks-queues-basic-calculator',
  'prep-stacks-queues-calculate-infix',
  'prep-stacks-queues-calculate-postfix',
  'prep-stacks-queues-infix-to-postfix',
  'prep-stacks-queues-prefix-to-postfix',
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
  'prep-strings-minimum-time-difference',
  'prep-strings-valid-number',
]);

const BINARY_STRING_IDS = new Set([
  'prep-math-add-binary',
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
]);

const OPERATION_IDS = new Set([
  'prep-design-design-in-memory-file-system',
  'prep-design-detect-squares',
  'prep-design-logger-rate-limiter',
  'prep-design-range-module',
  'prep-design-sequentially-ordinal-rank-tracker',
  'prep-design-snapshot-array',
  'prep-design-stock-price-fluctuation',
  'prep-design-version-control-snapshot',
  'prep-design-lru-cache',
  'prep-stacks-queues-implement-queue-with-max',
  'prep-stacks-queues-implement-stack-with-min',
  'prep-tries-implement-trie-methods',
]);

const ROW_ORDERED_MATRIX_IDS = new Set(['imp-55-leftmost-column-with-at-least-a-one']);

const INTERVAL_IDS = new Set([
  'imp-50-find-right-interval',
  'prep-design-amount-of-new-area-painted-each-day',
  'prep-design-my-calendar-i',
  'prep-intervals-count-intervals-range',
  'prep-intervals-draw-skyline',
  'prep-intervals-insert-interval',
  'prep-intervals-is-overlapped',
  'prep-intervals-meeting-rooms-ii',
  'prep-intervals-schedule-meetings',
  'prep-intervals-weighted-job-scheduler',
  'prep-hash-maps-find-year-with-most-population',
]);

const BINARY_MATRIX_IDS = new Set([
  'imp-0-07-shortest-distance-from-all-buildings',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati',
  'imp-12-shortest-path-in-binary-matrix',
  'imp-55-leftmost-column-with-at-least-a-one',
  'imp-70-maximal-rectangle',
  'imp-71-maximal-square',
  'prep-matrices-battleships-in-a-board',
  'prep-matrices-fill-rows-and-columns-with-1s',
  'prep-matrices-longest-line-of-consecutive-one-in-matrix',
  'prep-matrices-max-region',
  'prep-matrices-remove-all-ones-with-row-and-column-flips',
]);

const MATRIX_TRANSPOSE_IDS = new Set([
  ...BINARY_MATRIX_IDS,
  'imp-5-swim-in-rising-water',
  'imp-13-robot-room-cleaner',
  'imp-74-minimum-path-sum',
  'prep-matrices-min-distance-of-meeting-point',
]);

const TREE_VALUE_REFERENCE_FIELDS = new Set(['a', 'b', 'destValue', 'p', 'q', 'startValue']);

const NUMERIC_DATA_FIELDS = new Set([
  'a',
  'amount',
  'arr',
  'b',
  'bombs',
  'books',
  'calls',
  'chunks',
  'candidates',
  'capacity',
  'coins',
  'customers',
  'encoding',
  'grades',
  'height',
  'heights',
  'intervals',
  'jobs',
  'l1',
  'l2',
  'list',
  'lists',
  'mat',
  'matrix',
  'nums',
  'nums1',
  'nums2',
  'pairs',
  'paint',
  'points',
  'prices',
  'properties',
  'location',
  'root',
  'ribbons',
  'scores',
  'shared',
  'stores',
  'sub',
  'stream',
  'streams',
  'target',
  'vals',
  'val',
  'values',
  'weights',
  'years',
  'shelfWidth',
  'arrival',
  'load',
  'moveCost',
  'pushCost',
]);

const RELATED_NUMERIC_FIELDS = new Set([
  'amount',
  'capacity',
  'insertVal',
  'key',
  'num',
  'p',
  'q',
  'target',
  'val',
  'x',
  'y',
]);

const STRING_DATA_FIELDS = new Set([
  'a',
  'arr',
  'b',
  'beginWord',
  'board',
  'chars',
  'chunks',
  'contacts',
  'colors',
  'content',
  'dict',
  'departments',
  'entries',
  'employees',
  'endWord',
  'exp',
  'goal',
  'ingredients',
  'insert',
  'letters',
  'lines',
  'list',
  'lists',
  'magazine',
  'note',
  'num1',
  'num2',
  'pairs',
  'path',
  'postfix',
  'recipes',
  'root',
  's',
  's1',
  's2',
  'search',
  'sentence',
  'source',
  'start',
  'str',
  'strs',
  'supplies',
  't',
  'target',
  'targetWords',
  'text',
  'timePoints',
  'tokens',
  'word',
  'wordDict',
  'wordList',
  'words',
]);

function isRecord(value: RunnerJsonValue): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function mapJson(value: RunnerJsonValue, mapNumber: (value: number) => number): RunnerJsonValue {
  if (typeof value === 'number') return mapNumber(value);
  if (Array.isArray(value)) return value.map((entry) => mapJson(entry, mapNumber));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, mapJson(entry, mapNumber)]),
    );
  }
  return value;
}

function numericScale(value: RunnerJsonValue): RunnerJsonValue | null {
  let changed = false;
  let invalid = false;
  const result = mapJson(value, (number) => {
    if (number === 0) return number;
    const scaled = number * 2;
    if (!Number.isSafeInteger(scaled)) {
      invalid = true;
      return number;
    }
    changed = true;
    return scaled;
  });
  return changed && !invalid ? result : null;
}

function scaleSelectedFields(record: JsonRecord, fields: ReadonlySet<string>): JsonRecord | null {
  const next: JsonRecord = { ...record };
  let changed = false;
  for (const [key, value] of Object.entries(record)) {
    if (!fields.has(key)) continue;
    const scaled = numericScale(value);
    if (scaled === null) continue;
    next[key] = scaled;
    changed = true;
  }
  return changed ? next : null;
}

function rotate<T>(items: readonly T[]): T[] {
  return items.length > 1 ? [...items.slice(1), items[0]!] : [...items];
}

function rotateSequence(record: JsonRecord): JsonRecord | null {
  for (const key of ['nums', 'values', 'arr', 'list', 'l1', 'l2', 'nums1', 'nums2']) {
    const value = record[key];
    if (!Array.isArray(value) || value.length < 2) continue;
    return { ...record, [key]: rotate(value) };
  }
  return null;
}

function rotateGraph(record: JsonRecord): JsonRecord | null {
  const adjacency = record.adj;
  const count = Array.isArray(adjacency)
    ? adjacency.length
    : typeof record.n === 'number' && Number.isInteger(record.n)
      ? record.n
      : 0;
  if (count < 2) return null;
  const rename = (vertex: number) => (vertex + 1) % count;
  const next: JsonRecord = { ...record };
  if (Array.isArray(adjacency)) {
    if (
      !adjacency.every(
        (neighbors) =>
          Array.isArray(neighbors) &&
          neighbors.every(
            (neighbor) =>
              typeof neighbor === 'number' &&
              Number.isInteger(neighbor) &&
              neighbor >= 0 &&
              neighbor < count,
          ),
      )
    ) {
      return null;
    }
    const nextAdjacency: RunnerJsonValue[] = Array.from({ length: count }, () => []);
    adjacency.forEach((neighbors, oldVertex) => {
      nextAdjacency[rename(oldVertex)] = (neighbors as RunnerJsonValue[]).map((neighbor) =>
        rename(neighbor as number),
      );
    });
    next.adj = nextAdjacency;
  }
  for (const key of ['pos', 'vals', 'scores']) {
    const parallel = record[key];
    if (Array.isArray(parallel) && parallel.length === count) {
      const relabeled: RunnerJsonValue[] = Array.from({ length: count }, () => null);
      parallel.forEach((value, oldVertex) => {
        relabeled[rename(oldVertex)] = value;
      });
      next[key] = relabeled;
    }
  }
  for (const key of ['dest', 'dst', 'query', 'src', 'start']) {
    const vertex = record[key];
    if (typeof vertex === 'number' && Number.isInteger(vertex) && vertex >= 0 && vertex < count) {
      next[key] = rename(vertex);
    }
  }
  if (Array.isArray(record.edges)) {
    let valid = true;
    const edges = record.edges.map((edge) => {
      if (!Array.isArray(edge) || edge.length < 2) {
        valid = false;
        return edge;
      }
      const [from, to, ...rest] = edge;
      if (
        typeof from !== 'number' ||
        typeof to !== 'number' ||
        !Number.isInteger(from) ||
        !Number.isInteger(to) ||
        from < 0 ||
        to < 0 ||
        from >= count ||
        to >= count
      ) {
        valid = false;
        return edge;
      }
      return [rename(from), rename(to), ...rest];
    });
    if (!valid) return null;
    next.edges = edges;
  }
  if (!Array.isArray(adjacency) && !Array.isArray(record.edges)) return null;
  return next;
}

function transposeMatrix(record: JsonRecord): JsonRecord | null {
  for (const key of ['board', 'grid', 'mat', 'matrix', 'room']) {
    const matrix = record[key];
    if (!Array.isArray(matrix) || matrix.length < 2 || !matrix.every(Array.isArray)) continue;
    const rows = matrix as RunnerJsonValue[][];
    const width = rows[0]?.length ?? 0;
    if (width < 2 || !rows.every((row) => row.length === width)) continue;
    const transposed = Array.from({ length: width }, (_, column) =>
      rows.map((row) => row[column]!),
    );
    const next: JsonRecord = { ...record, [key]: transposed };
    if (key === 'room' && Array.isArray(record.start) && record.start.length === 2) {
      next.start = [record.start[1]!, record.start[0]!];
    }
    return next;
  }
  return null;
}

function rotateMatrixRows(record: JsonRecord): JsonRecord | null {
  for (const key of ['board', 'grid', 'mat', 'matrix']) {
    const matrix = record[key];
    if (!Array.isArray(matrix) || matrix.length < 2 || !matrix.every(Array.isArray)) continue;
    return { ...record, [key]: rotate(matrix) };
  }
  return null;
}

function translateIntervals(record: JsonRecord): JsonRecord | null {
  const intervalKeys = new Set([
    'books',
    'buildings',
    'customers',
    'ins',
    'intervals',
    'jobs',
    'meetings',
    'p1',
    'p2',
    'paint',
    'q1',
    'q2',
    'stores',
    'x',
    'years',
  ]);
  const next: JsonRecord = { ...record };
  let changed = false;
  for (const [key, value] of Object.entries(record)) {
    if (!intervalKeys.has(key)) continue;
    let invalid = false;
    const translated = mapJson(value, (number) => {
      const result = number + 11;
      if (!Number.isSafeInteger(result)) invalid = true;
      return result;
    });
    if (invalid) return null;
    next[key] = translated;
    changed = true;
  }
  return changed ? next : null;
}

function shiftLetter(character: string, direction: 1 | -1): string {
  const code = character.charCodeAt(0);
  if (code >= 97 && code <= 122) return String.fromCharCode(code + direction);
  if (code >= 65 && code <= 90) return String.fromCharCode(code + direction);
  return character;
}

function stringValues(value: RunnerJsonValue, output: string[] = []): string[] {
  if (typeof value === 'string') output.push(value);
  else if (Array.isArray(value)) value.forEach((entry) => stringValues(entry, output));
  else if (isRecord(value)) Object.values(value).forEach((entry) => stringValues(entry, output));
  return output;
}

function shiftAlphabet(record: JsonRecord): JsonRecord | null {
  const selected = Object.entries(record).filter(([key]) => STRING_DATA_FIELDS.has(key));
  const strings = selected.flatMap(([, value]) => stringValues(value));
  const letters = strings.join('');
  const direction: 1 | -1 | null = !/[zZ]/.test(letters) ? 1 : !/[aA]/.test(letters) ? -1 : null;
  if (direction === null || !/[a-zA-Z]/.test(letters)) return null;
  const rewrite = (value: RunnerJsonValue): RunnerJsonValue => {
    if (typeof value === 'string') {
      return [...value].map((character) => shiftLetter(character, direction)).join('');
    }
    if (Array.isArray(value)) return value.map(rewrite);
    if (isRecord(value)) {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, rewrite(entry)]));
    }
    return value;
  };
  return {
    ...record,
    ...Object.fromEntries(selected.map(([key, value]) => [key, rewrite(value)])),
  };
}

function cyclicAlphabetShift(record: JsonRecord): JsonRecord | null {
  const selected = Object.entries(record).filter(([key]) => STRING_DATA_FIELDS.has(key));
  const strings = selected.flatMap(([, value]) => stringValues(value));
  if (!/[a-zA-Z]/.test(strings.join(''))) return null;
  const rewrite = (value: RunnerJsonValue): RunnerJsonValue => {
    if (typeof value === 'string') {
      return [...value]
        .map((character) => {
          const code = character.charCodeAt(0);
          if (code >= 97 && code <= 122) return String.fromCharCode(97 + ((code - 96) % 26));
          if (code >= 65 && code <= 90) return String.fromCharCode(65 + ((code - 64) % 26));
          return character;
        })
        .join('');
    }
    if (Array.isArray(value)) return value.map(rewrite);
    if (isRecord(value)) {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, rewrite(entry)]));
    }
    return value;
  };
  return {
    ...record,
    ...Object.fromEntries(selected.map(([key, value]) => [key, rewrite(value)])),
  };
}

function mirrorRestrictedAlphabet(record: JsonRecord, problemId: string): JsonRecord | null {
  const keys =
    problemId === 'prep-strings-swap-adjacent-in-lr-string' ? ['start', 'target'] : ['s'];
  const next: JsonRecord = { ...record };
  let changed = false;
  for (const key of keys) {
    const value = record[key];
    if (typeof value !== 'string') return null;
    const mirrored = [...value]
      .reverse()
      .map((character) => {
        if (character === 'a') return 'b';
        if (character === 'b') return 'a';
        if (character === 'L') return 'R';
        if (character === 'R') return 'L';
        return character;
      })
      .join('');
    next[key] = mirrored;
    changed ||= mirrored !== value;
  }
  return changed ? next : null;
}

function mutateDigits(record: JsonRecord): JsonRecord | null {
  const selected = Object.entries(record).filter(([key]) =>
    new Set([
      'a',
      'b',
      'digits',
      'exp',
      'expr',
      'num',
      'num1',
      'num2',
      'postfix',
      's',
      'timePoints',
      'tokens',
    ]).has(key),
  );
  let changed = false;
  const rewrite = (value: RunnerJsonValue): RunnerJsonValue => {
    if (changed) return value;
    if (typeof value === 'string') {
      const index = [...value].findIndex((character) => /[0-9]/.test(character));
      if (index < 0) return value;
      const characters = [...value];
      const digit = characters[index]!;
      characters[index] =
        digit === '9'
          ? '8'
          : digit === '1' && /^[01]+$/.test(value)
            ? '0'
            : String(Number(digit) + 1);
      changed = true;
      return characters.join('');
    }
    if (Array.isArray(value)) return value.map(rewrite);
    return value;
  };
  const next = {
    ...record,
    ...Object.fromEntries(selected.map(([key, value]) => [key, rewrite(value)])),
  };
  return changed ? next : null;
}

function mutateBinaryStrings(record: JsonRecord): JsonRecord | null {
  const next: JsonRecord = { ...record };
  for (const key of ['a', 'b', 's']) {
    const value = record[key];
    if (typeof value !== 'string' || !/^[01]+$/.test(value)) continue;
    if (value.length === 1) {
      next[key] = value === '1' ? '10' : '1';
    } else {
      next[key] = `${value.slice(0, -1)}${value.endsWith('1') ? '0' : '1'}`;
    }
    return next;
  }
  return null;
}

function shiftTimePoints(record: JsonRecord): JsonRecord | null {
  const points = record.timePoints;
  if (!Array.isArray(points) || !points.every((point) => typeof point === 'string')) return null;
  const shifted = points.map((point) => {
    const match = /^(\d{2}):(\d{2})$/.exec(point as string);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;
    const total = (hour * 60 + minute + 7) % (24 * 60);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  });
  return shifted.some((point) => point === null) ? null : { ...record, timePoints: shifted };
}

function shiftLogMessages(record: JsonRecord): JsonRecord | null {
  const lines = record.lines;
  if (!Array.isArray(lines) || !lines.every((line) => typeof line === 'string')) return null;
  const messages = lines.map((line) => (line as string).slice((line as string).indexOf(':') + 1));
  const letters = messages.join('');
  const direction: 1 | -1 | null = !/[zZ]/.test(letters) ? 1 : !/[aA]/.test(letters) ? -1 : null;
  if (direction === null || !/[a-zA-Z]/.test(letters)) return null;
  return {
    ...record,
    lines: lines.map((line) => {
      const text = line as string;
      const separator = text.indexOf(':');
      if (separator < 0) return text;
      return `${text.slice(0, separator + 1)}${[...text.slice(separator + 1)]
        .map((character) => shiftLetter(character, direction))
        .join('')}`;
    }),
  };
}

function stepBoundedNumber(record: JsonRecord, key: string, maximum: number): JsonRecord | null {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value >= maximum) return null;
  return { ...record, [key]: value + 1 };
}

function extendExpressionDigits(record: JsonRecord): JsonRecord | null {
  const value = record.num;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || value.length >= 9) return null;
  return { ...record, num: `${value}0` };
}

function replayReadOperation(record: JsonRecord): JsonRecord | null {
  const operations = record.ops;
  if (!Array.isArray(operations) || operations.length === 0) return null;
  if (
    operations.every((operation) => isRecord(operation) && 'ts' in operation && 'msg' in operation)
  ) {
    return { ...record, ops: [...operations, structuredClone(operations.at(-1)!)] };
  }
  const readableKinds = new Set([
    'count',
    'current',
    'findMedian',
    'get',
    'ls',
    'max',
    'maximum',
    'min',
    'minimum',
    'query',
    'read',
    'report',
    'search',
    'shouldPrintMessage',
    'startsWith',
  ]);
  const readable = [...operations]
    .reverse()
    .find(
      (operation) =>
        isRecord(operation) &&
        typeof operation.kind === 'string' &&
        readableKinds.has(operation.kind),
    );
  if (!readable) return null;
  return { ...record, ops: [...operations, structuredClone(readable)] };
}

function extendLoadBalancer(record: JsonRecord): JsonRecord | null {
  if (!Array.isArray(record.servers) || !Array.isArray(record.ops)) return null;
  return { ...record, ops: [...record.ops, { kind: 'next' }] };
}

function replayPhoneLookup(record: JsonRecord): JsonRecord | null {
  if (!Array.isArray(record.ops)) return null;
  const numbered = record.ops.find(
    (op) =>
      isRecord(op) && op.kind === 'add' && typeof op.number === 'string' && /^\d+$/.test(op.number),
  );
  if (numbered === undefined || !isRecord(numbered) || typeof numbered.number !== 'string')
    return null;
  return {
    ...record,
    ops: [...record.ops, { kind: 'lookup', number: numbered.number }],
  };
}

function mirrorParentheses(record: JsonRecord): JsonRecord | null {
  const key = typeof record.s === 'string' ? 's' : 'str';
  const value = record[key];
  if (typeof value !== 'string' || !/[()[\]{}]/.test(value)) return null;
  const counterpart: Record<string, string> = {
    '(': ')',
    ')': '(',
    '[': ']',
    ']': '[',
    '{': '}',
    '}': '{',
  };
  const mirrored = [...value]
    .reverse()
    .map((character) => counterpart[character] ?? character)
    .join('');
  return mirrored === value ? null : { ...record, [key]: mirrored };
}

function stepScalar(record: JsonRecord): JsonRecord | null {
  for (const key of ['n', 'num', 'target', 'x', 'base', 'big', 'medium', 'small', 'hi']) {
    const value = record[key];
    if (!Number.isSafeInteger(value) || typeof value !== 'number') continue;
    const next = value >= 0 ? value + 1 : value - 1;
    if (!Number.isSafeInteger(next) || Math.abs(next) > 10_000) continue;
    return { ...record, [key]: next };
  }
  return null;
}

function scaleNodeValues(record: JsonRecord): JsonRecord | null {
  const nodes = record.nodes;
  if (!Array.isArray(nodes) || nodes.length === 0 || !nodes.every(isRecord)) return null;
  let changed = false;
  const nextNodes = nodes.map((node) => {
    const value = node.val;
    if (typeof value === 'number' && Number.isSafeInteger(value * 2)) {
      changed ||= value !== 0;
      return { ...node, val: value * 2 };
    }
    return node;
  });
  if (changed) return { ...record, nodes: nextNodes };
  const branch = nodes.findIndex(
    (node) => Array.isArray(node.children) && node.children.length > 1,
  );
  if (branch < 0) return null;
  nextNodes[branch] = {
    ...nextNodes[branch]!,
    children: [...(nextNodes[branch]!.children as RunnerJsonValue[])].reverse(),
  };
  return { ...record, nodes: nextNodes };
}

function scaleTree(record: JsonRecord, problemId: string): JsonRecord | null {
  const tree = record.tree;
  if (!Array.isArray(tree)) return null;
  const next = scaleSelectedFields(record, new Set(['tree', ...TREE_VALUE_REFERENCE_FIELDS]));
  if (!next) return null;
  if (TREE_SUM_TARGET_IDS.has(problemId)) {
    const k = record.k;
    if (typeof k !== 'number' || !Number.isSafeInteger(k * 2)) return null;
    next.k = k * 2;
  }
  return next;
}

interface PrivateCaseAttempt {
  family: PrivateCaseFamily;
  input: RunnerJsonValue | null;
  legality: string;
}

/** Bounds that keep a derived input small and its one-of answer set enumerable. */
const MAX_STEPPED_SCALAR = 10_000;
const MAX_RANDOM_RANGE = 64;
const MAX_PERMUTED_LETTERS = 8;
const MAX_HAPPY_STRING_LETTERS = 12;
/** Seven sorted values already admit 17 height-balanced BSTs; six admit at most six. */
const MAX_BALANCED_BST_VALUES = 6;

function isSafeIntegerValue(value: RunnerJsonValue | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

/** One step along the alphabet for lowercase-only text, or null when a letter would leave a-z. */
function lowercaseShift(texts: readonly string[]): ((text: string) => string) | null {
  if (!texts.every((text) => /^[a-z]*$/.test(text))) return null;
  const letters = texts.join('');
  const direction: 1 | -1 | null = !letters.includes('z') ? 1 : !letters.includes('a') ? -1 : null;
  if (direction === null || letters.length === 0) return null;
  return (text) => [...text].map((character) => shiftLetter(character, direction)).join('');
}

function doubleBitmasks(record: JsonRecord): JsonRecord | null {
  const values = record.d;
  if (!Array.isArray(values) || !values.some((value) => value !== 0)) return null;
  if (
    !values.every(
      (value) => isSafeIntegerValue(value) && value >= 0 && Number.isSafeInteger(value * 2),
    )
  ) {
    return null;
  }
  return { ...record, d: (values as number[]).map((value) => value * 2) };
}

function shiftTweetWords(record: JsonRecord): JsonRecord | null {
  const tweets = record.tweets;
  if (!Array.isArray(tweets) || tweets.length === 0) return null;
  if (!tweets.every((tweet) => isRecord(tweet) && typeof tweet.word === 'string')) return null;
  const entries = tweets as JsonRecord[];
  const shift = lowercaseShift(entries.map((tweet) => tweet.word as string));
  if (!shift) return null;
  return {
    ...record,
    tweets: entries.map((tweet) => ({ ...tweet, word: shift(tweet.word as string) })),
  };
}

function appendRisingEvenPart(record: JsonRecord): JsonRecord | null {
  const finalSum = record.finalSum;
  if (!isSafeIntegerValue(finalSum) || finalSum <= 0 || finalSum % 2 !== 0) return null;
  if (finalSum > MAX_STEPPED_SCALAR) return null;
  const half = finalSum / 2;
  let parts = 0;
  while (((parts + 1) * (parts + 2)) / 2 <= half) parts += 1;
  // Sets of `parts` distinct positive integers summing to `half` match the
  // partitions of this leftover, so the maximal split is unique only for 0 or 1.
  const leftover = half - (parts * (parts + 1)) / 2;
  if (leftover > 1) return null;
  const next = finalSum + 2 * (parts + 1);
  return next <= MAX_STEPPED_SCALAR ? { ...record, finalSum: next } : null;
}

function translateRandomRange(record: JsonRecord): JsonRecord | null {
  const { minVal, maxVal, seed } = record;
  if (!isSafeIntegerValue(minVal) || !isSafeIntegerValue(maxVal) || !isSafeIntegerValue(seed)) {
    return null;
  }
  if (Math.abs(minVal) >= MAX_STEPPED_SCALAR || Math.abs(maxVal) >= MAX_STEPPED_SCALAR) return null;
  if (Math.abs(maxVal - minVal) + 1 > MAX_RANDOM_RANGE || !Number.isSafeInteger(seed + 1)) {
    return null;
  }
  return { ...record, minVal: minVal + 1, maxVal: maxVal + 1, seed: seed + 1 };
}

function extendFreeRange(record: JsonRecord): JsonRecord | null {
  const { maxVal, blocked, seed } = record;
  if (!isSafeIntegerValue(maxVal) || maxVal < 0 || maxVal + 2 > MAX_RANDOM_RANGE) return null;
  if (!Array.isArray(blocked) || !blocked.every((value) => isSafeIntegerValue(value))) return null;
  if (!isSafeIntegerValue(seed) || !Number.isSafeInteger(seed + 1)) return null;
  return { ...record, maxVal: maxVal + 1, seed: seed + 1 };
}

function transposeRowStrings(record: JsonRecord): JsonRecord | null {
  const grid = record.grid;
  if (!Array.isArray(grid) || grid.length === 0) return null;
  if (!grid.every((row) => typeof row === 'string')) return null;
  const rows = grid as string[];
  const width = rows[0]!.length;
  if (width === 0 || !rows.every((row) => row.length === width && /^[XY.]+$/.test(row))) {
    return null;
  }
  const cells = rows.join('');
  if (!cells.includes('X') || !cells.includes('Y')) return null;
  return {
    ...record,
    grid: Array.from({ length: width }, (_, column) => rows.map((row) => row[column]!).join('')),
  };
}

function shiftOrderAndText(record: JsonRecord): JsonRecord | null {
  const { order, s } = record;
  if (typeof order !== 'string' || typeof s !== 'string') return null;
  if (s.length > MAX_PERMUTED_LETTERS || new Set(order).size !== order.length) return null;
  const shift = lowercaseShift([order, s]);
  return shift ? { ...record, order: shift(order), s: shift(s) } : null;
}

function addOneLetterA(record: JsonRecord): JsonRecord | null {
  const { a, b, c } = record;
  if (!isSafeIntegerValue(a) || !isSafeIntegerValue(b) || !isSafeIntegerValue(c)) return null;
  if (a < 0 || b < 0 || c < 0 || a + b + c + 1 > MAX_HAPPY_STRING_LETTERS) return null;
  return { ...record, a: a + 1 };
}

function doubleSortedValues(record: JsonRecord, key: 'list' | 'nums'): JsonRecord | null {
  const values = record[key];
  if (!Array.isArray(values) || values.length > MAX_BALANCED_BST_VALUES) return null;
  if (!values.every((value) => isSafeIntegerValue(value) && Number.isSafeInteger(value * 2))) {
    return null;
  }
  const sorted = values as number[];
  if (sorted.some((value, index) => index > 0 && sorted[index - 1]! >= value)) return null;
  if (!sorted.some((value) => value !== 0)) return null;
  return { ...record, [key]: sorted.map((value) => value * 2) };
}

function translateRelationalKeys(record: JsonRecord): JsonRecord | null {
  const translated: JsonRecord = {};
  let changed = false;
  for (const [table, rows] of Object.entries(record)) {
    if (!Array.isArray(rows)) return null;
    const nextRows: RunnerJsonValue[] = [];
    for (const value of rows) {
      if (!isRecord(value)) return null;
      const row: JsonRecord = { ...value };
      for (const key of ['id', 'customerId', 'departmentId', 'managerId']) {
        const current = row[key];
        if (typeof current !== 'number' || (key === 'managerId' && current === 0)) continue;
        if (!Number.isSafeInteger(current) || !Number.isSafeInteger(current + 1000)) return null;
        row[key] = current + 1000;
        changed = true;
      }
      nextRows.push(row);
    }
    translated[table] = nextRows;
  }
  return changed ? translated : null;
}

/**
 * Hand-written derivations for problems whose inputs no shared family fits.
 * Each one is exclusive: when it declines a sample, the next sample is tried
 * and the shared fallbacks below are not, because they were never read against
 * these statements (an alphabet shift of `s` alone, or a scaled 7-value list
 * whose balanced-BST answer set is too large to enumerate, for example).
 */
const PROBLEM_SPECIFIC_ATTEMPTS: Readonly<
  Record<string, (record: JsonRecord) => PrivateCaseAttempt>
> = {
  'prep-design-load-balancer': (record) => ({
    family: 'operation-replay',
    input: extendLoadBalancer(record),
    legality: 'one more next call advances the cursor without changing the server list',
  }),
  'prep-design-phone-directory': (record) => ({
    family: 'operation-replay',
    input: replayPhoneLookup(record),
    legality: 'an added digit-string number can be looked up again without changing contacts',
  }),
  'imp-0-04-graph-traversal': (record) => ({
    family: 'graph-label-rotation',
    input: rotateGraph(record),
    legality:
      'vertex labels are bijectively renamed with every neighbor row kept in order, so adj stays a symmetric adjacency list over 0..n-1 and both traversals start from the vertex now labelled 0',
  }),
  'imp-1-subset-component': (record) => ({
    family: 'numeric-scale',
    input: doubleBitmasks(record),
    legality:
      'doubling renames bit i to bit i+1 in every value; values stay non-negative safe integers far below bit 63, and the injective bit renaming keeps every overlap, so each subset keeps its component count',
  }),
  'prep-hash-maps-find-top-k-tweet-words-in-last': (record) => ({
    family: 'alphabet-shift',
    input: shiftTweetWords(record),
    legality:
      'every tweet word moves one letter along a-z without leaving it, a monotone renaming that keeps word equality and alphabetical tie order, while times, now, window and k stay fixed',
  }),
  'prep-math-maximum-split-of-positive-even-integers': (record) => ({
    family: 'scalar-step',
    input: appendRisingEvenPart(record),
    legality:
      'finalSum grows by the next rising even part 2(k+1), so it stays positive and even with the same leftover after 2+4+...+2(k+1); the largest split gains one part and stays unique because that leftover is 0 or 1',
  }),
  'prep-math-random-number': (record) => ({
    family: 'interval-translation',
    input: translateRandomRange(record),
    legality:
      'both bounds move up by one, keeping their order and the inclusive range size, and the seed steps to another integer; all three stay plain integers, which is all the statement requires',
  }),
  'prep-math-random-number-not-in-array': (record) => ({
    family: 'scalar-step',
    input: extendFreeRange(record),
    legality:
      'maxVal grows by one and the seed steps to another integer while blocked is unchanged; maxVal stays a non-negative integer, and blocked values outside [0, maxVal] still block nothing',
  }),
  'prep-matrices-nearest-bikes': (record) => ({
    family: 'matrix-transpose',
    input: transposeRowStrings(record),
    legality:
      "transposing the row strings swaps rows and columns: the grid stays rectangular over the same 'Y', 'X' and '.' cells with at least one worker and one bike, and |row difference| + |column difference| is symmetric in the two axes",
  }),
  'prep-strings-custom-sort-string': (record) => ({
    family: 'alphabet-shift',
    input: shiftOrderAndText(record),
    legality:
      'order and s are renamed by the same one-step shift without leaving a-z, so order keeps distinct lowercase letters, s stays lowercase, and every precedence order imposes on s is preserved',
  }),
  'prep-strings-longest-happy-string': (record) => ({
    family: 'scalar-step',
    input: addOneLetterA(record),
    legality:
      'a steps up by one while b and c stay fixed, so the input is still three small non-negative letter counts, the only constraint the statement places on it',
  }),
  'prep-trees-convert-sorted-array-to-bst': (record) => ({
    family: 'numeric-scale',
    input: doubleSortedValues(record, 'nums'),
    legality:
      'doubling keeps nums a strictly increasing integer array, so the same height-balanced shapes hold the doubled values; at most six values keep the answer set small',
  }),
  'prep-trees-convert-sorted-linked-list-to-bst': (record) => ({
    family: 'numeric-scale',
    input: doubleSortedValues(record, 'list'),
    legality:
      'doubling keeps the list values strictly increasing integers, so the same height-balanced shapes hold the doubled values; at most six values keep the answer set small',
  }),
};

function candidate(
  family: PrivateCaseFamily,
  from: string,
  input: RunnerJsonValue | null,
  legality: string,
  published: readonly PrivateCaseSample[],
): PrivateCaseDerivation {
  if (input === null) return { ok: false, reason: `${family} structural guard declined` };
  const serialized = JSON.stringify(input);
  if (published.some((sample) => JSON.stringify(sample.value) === serialized)) {
    return { ok: false, reason: `${family} produced a published input` };
  }
  return { ok: true, candidate: { family, from, input, legality } };
}

export function derivePrivateCase(
  problemId: string,
  samples: readonly PrivateCaseSample[],
): PrivateCaseDerivation {
  let lastReason = 'no record-shaped sample';
  for (const base of samples) {
    if (!isRecord(base.value)) continue;
    const record = base.value;
    if (DATABASE_INTERVIEW_IDS.has(problemId)) {
      const result = candidate(
        'relational-key-translation',
        base.id,
        translateRelationalKeys(record),
        'every primary and foreign key moves by the same offset, preserving joins, uniqueness, missing references, and root sentinel 0',
        samples,
      );
      if (result.ok) return result;
      lastReason = result.reason;
      continue;
    }
    const specific = PROBLEM_SPECIFIC_ATTEMPTS[problemId];
    if (specific) {
      const attempt = specific(record);
      const result = candidate(attempt.family, base.id, attempt.input, attempt.legality, samples);
      if (result.ok) return result;
      lastReason = result.reason;
      continue;
    }
    const attempts: PrivateCaseAttempt[] = [];
    if (GRAPH_IDS.has(problemId)) {
      attempts.push({
        family: 'graph-label-rotation',
        input: rotateGraph(record),
        legality:
          'vertex labels are bijectively renamed while adjacency and vertex references stay aligned',
      });
    }
    if (INTERVAL_IDS.has(problemId)) {
      attempts.push({
        family: 'interval-translation',
        input: translateIntervals(record),
        legality:
          'interval coordinates and numeric payloads translate together, preserving order, overlap, duration, and positivity',
      });
    }
    if (RESTRICTED_ALPHABET_IDS.has(problemId)) {
      attempts.push({
        family: 'alphabet-mirror',
        input: mirrorRestrictedAlphabet(record, problemId),
        legality: 'the problem alphabet is preserved while direction is mirrored bijectively',
      });
    }
    if (PARENTHESES_IDS.has(problemId)) {
      attempts.push({
        family: 'parentheses-mirror',
        input: mirrorParentheses(record),
        legality:
          'reverse-and-swap is a bijection over delimiter structure and preserves balance constraints',
      });
    }
    if (DIGIT_INPUT_IDS.has(problemId)) {
      attempts.push({
        family: 'digit-mutation',
        input:
          problemId === 'imp-31-expression-add-operators'
            ? extendExpressionDigits(record)
            : BINARY_STRING_IDS.has(problemId)
              ? mutateBinaryStrings(record)
              : problemId === 'prep-strings-minimum-time-difference'
                ? shiftTimePoints(record)
                : mutateDigits(record),
        legality:
          problemId === 'imp-31-expression-add-operators'
            ? 'appending zero preserves the digit grammar and every prior solution extends with +0'
            : BINARY_STRING_IDS.has(problemId)
              ? 'one trailing bit changes while the binary grammar and nonzero leading bit stay valid'
              : problemId === 'prep-strings-minimum-time-difference'
                ? 'every valid clock time moves by seven minutes modulo one day'
                : 'one digit changes without altering the grammar, container shape, or digit domain',
      });
    }
    if (OPERATION_IDS.has(problemId)) {
      attempts.push({
        family: 'operation-replay',
        input: replayReadOperation(record),
        legality: 'a previously valid observation request is repeated against the same live state',
      });
    }
    if (problemId === 'heap-operations') {
      attempts.push({
        family: 'numeric-scale',
        input: numericScale(record),
        legality:
          'positive scaling preserves the operation script, heap ordering, and extracted-value order',
      });
    }
    if (ROW_ORDERED_MATRIX_IDS.has(problemId)) {
      attempts.push({
        family: 'matrix-row-rotation',
        input: rotateMatrixRows(record),
        legality: 'whole rows are reordered without changing any row-local ordering constraint',
      });
    } else if (MATRIX_TRANSPOSE_IDS.has(problemId)) {
      attempts.push({
        family: 'matrix-transpose',
        input: transposeMatrix(record),
        legality: 'transpose preserves rectangularity and the matrix value domain',
      });
    }
    if (Array.isArray(record.tree)) {
      attempts.push({
        family: 'tree-value-scale',
        input: scaleTree(record, problemId),
        legality:
          'positive scaling preserves tree shape, value equality, ordering, signs, and zero locations',
      });
    }
    if (Array.isArray(record.nodes)) {
      attempts.push({
        family: 'node-value-scale',
        input: scaleNodeValues(record),
        legality:
          'only node payloads or sibling order change; pointer indices remain in range and topology stays acyclic',
      });
    }
    if (DOMAIN_CONSTRAINED_SEQUENCE_IDS.has(problemId)) {
      attempts.push({
        family: 'sequence-rotation',
        input: rotateSequence(record),
        legality: 'rotation preserves the exact multiset and its domain constraints',
      });
    }
    if (problemId === 'prep-strings-group-shifted-strings') {
      attempts.push({
        family: 'alphabet-shift',
        input: cyclicAlphabetShift(record),
        legality: 'cyclic alphabet renaming preserves every modulo-26 shift signature',
      });
    }
    if (problemId === 'prep-design-log-analyzer') {
      attempts.push({
        family: 'alphabet-shift',
        input: shiftLogMessages(record),
        legality: 'log levels and delimiters stay fixed while only free-form messages are renamed',
      });
    }
    if (problemId === 'prep-math-convert-integer-to-roman-numeral') {
      attempts.push({
        family: 'scalar-step',
        input: stepBoundedNumber(record, 'num', 3999),
        legality: 'the integer remains inside the canonical Roman-numeral range 1 through 3999',
      });
    }
    attempts.push({
      family: 'alphabet-shift',
      input: shiftAlphabet(record),
      legality:
        'a monotone one-step alphabet mapping preserves lengths, equality patterns, and lexical order',
    });
    attempts.push({
      family: 'numeric-scale',
      input: scaleSelectedFields(
        record,
        new Set([...NUMERIC_DATA_FIELDS, ...RELATED_NUMERIC_FIELDS]),
      ),
      legality:
        'positive scaling preserves shape, equality, order, sign, distinctness, and zero locations',
    });
    attempts.push({
      family: 'matrix-transpose',
      input: transposeMatrix(record),
      legality: 'transpose preserves rectangularity and the matrix value domain',
    });
    attempts.push({
      family: 'scalar-step',
      input: stepScalar(record),
      legality: 'the scalar remains a bounded integer in the same nonnegative or negative domain',
    });

    for (const attempt of attempts) {
      const result = candidate(attempt.family, base.id, attempt.input, attempt.legality, samples);
      if (result.ok) return result;
      lastReason = result.reason;
    }
  }
  return { ok: false, reason: lastReason };
}
