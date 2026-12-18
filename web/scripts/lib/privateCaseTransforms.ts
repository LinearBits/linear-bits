import type { RunnerJsonValue } from '@/core/types';
import {
  type JsonRecord,
  STRING_DATA_FIELDS,
  TREE_SUM_TARGET_IDS,
  TREE_VALUE_REFERENCE_FIELDS,
} from './privateCaseFamilyIds';

export function isRecord(value: RunnerJsonValue): value is JsonRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function mapJson(
  value: RunnerJsonValue,
  mapNumber: (value: number) => number,
): RunnerJsonValue {
  if (typeof value === 'number') return mapNumber(value);
  if (Array.isArray(value)) return value.map((entry) => mapJson(entry, mapNumber));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, mapJson(entry, mapNumber)]),
    );
  }
  return value;
}

export function numericScale(value: RunnerJsonValue): RunnerJsonValue | null {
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

export function scaleSelectedFields(
  record: JsonRecord,
  fields: ReadonlySet<string>,
): JsonRecord | null {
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

export function rotate<T>(items: readonly T[]): T[] {
  return items.length > 1 ? [...items.slice(1), items[0]!] : [...items];
}

export function rotateSequence(record: JsonRecord): JsonRecord | null {
  for (const key of ['nums', 'values', 'arr', 'list', 'l1', 'l2', 'nums1', 'nums2']) {
    const value = record[key];
    if (!Array.isArray(value) || value.length < 2) continue;
    return { ...record, [key]: rotate(value) };
  }
  return null;
}

export function rotateGraph(record: JsonRecord): JsonRecord | null {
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

export function transposeMatrix(record: JsonRecord): JsonRecord | null {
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

export function rotateMatrixRows(record: JsonRecord): JsonRecord | null {
  for (const key of ['board', 'grid', 'mat', 'matrix']) {
    const matrix = record[key];
    if (!Array.isArray(matrix) || matrix.length < 2 || !matrix.every(Array.isArray)) continue;
    return { ...record, [key]: rotate(matrix) };
  }
  return null;
}

export function translateIntervals(record: JsonRecord): JsonRecord | null {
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

export function shiftLetter(character: string, direction: 1 | -1): string {
  const code = character.charCodeAt(0);
  if (code >= 97 && code <= 122) return String.fromCharCode(code + direction);
  if (code >= 65 && code <= 90) return String.fromCharCode(code + direction);
  return character;
}

export function stringValues(value: RunnerJsonValue, output: string[] = []): string[] {
  if (typeof value === 'string') output.push(value);
  else if (Array.isArray(value)) value.forEach((entry) => stringValues(entry, output));
  else if (isRecord(value)) Object.values(value).forEach((entry) => stringValues(entry, output));
  return output;
}

export function shiftAlphabet(record: JsonRecord): JsonRecord | null {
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

export function cyclicAlphabetShift(record: JsonRecord): JsonRecord | null {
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

export function mirrorRestrictedAlphabet(record: JsonRecord, problemId: string): JsonRecord | null {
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

export function mutateDigits(record: JsonRecord): JsonRecord | null {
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

export function mutateBinaryStrings(record: JsonRecord): JsonRecord | null {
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

export function shiftTimePoints(record: JsonRecord): JsonRecord | null {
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

export function shiftLogMessages(record: JsonRecord): JsonRecord | null {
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

export function stepBoundedNumber(
  record: JsonRecord,
  key: string,
  maximum: number,
): JsonRecord | null {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value >= maximum) return null;
  return { ...record, [key]: value + 1 };
}

export function extendExpressionDigits(record: JsonRecord): JsonRecord | null {
  const value = record.num;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || value.length >= 9) return null;
  return { ...record, num: `${value}0` };
}

export function replayReadOperation(record: JsonRecord): JsonRecord | null {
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

export function extendLoadBalancer(record: JsonRecord): JsonRecord | null {
  if (!Array.isArray(record.servers) || !Array.isArray(record.ops)) return null;
  return { ...record, ops: [...record.ops, { kind: 'next' }] };
}

export function replayPhoneLookup(record: JsonRecord): JsonRecord | null {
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

export function mirrorParentheses(record: JsonRecord): JsonRecord | null {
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

export function stepScalar(record: JsonRecord): JsonRecord | null {
  for (const key of ['n', 'num', 'target', 'x', 'base', 'big', 'medium', 'small', 'hi']) {
    const value = record[key];
    if (!Number.isSafeInteger(value) || typeof value !== 'number') continue;
    const next = value >= 0 ? value + 1 : value - 1;
    if (!Number.isSafeInteger(next) || Math.abs(next) > 10_000) continue;
    return { ...record, [key]: next };
  }
  return null;
}

export function scaleNodeValues(record: JsonRecord): JsonRecord | null {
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

export function scaleTree(record: JsonRecord, problemId: string): JsonRecord | null {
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
