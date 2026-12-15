import { countLabel } from '@/lib/utils/plural';
import { isRecord } from '@/lib/utils/isRecord';

type ProblemIllustrationKind =
  | 'grid'
  | 'sliding-window'
  | 'two-pointers'
  | 'binary-search'
  | 'array'
  | 'string'
  | 'linked-list'
  | 'tree'
  | 'heap'
  | 'graph'
  | 'intervals'
  | 'stack'
  | 'queue'
  | 'dynamic-programming'
  | 'backtracking'
  | 'generic';

type ArrayIllustrationVisual =
  | 'scan'
  | 'two-sum-pointers'
  | 'two-sum-map'
  | 'window'
  | 'bubble-sort'
  | 'selection-sort'
  | 'insertion-sort'
  | 'merge-sort'
  | 'quick-sort'
  | 'duplicate-missing'
  | 'duplicate-cycle'
  | 'intersection'
  | 'majority-vote'
  | 'jump-reach'
  | 'max-product'
  | 'stock-profit'
  | 'merge-arrays'
  | 'compact'
  | 'move-zeros'
  | 'dedupe'
  | 'next-permutation'
  | 'reverse'
  | 'rotate'
  | 'prefix-suffix'
  | 'container-water'
  | 'rain-water'
  | 'histogram'
  | 'task-schedule';

const NUMERIC_ARRAY_VISUALS: ReadonlySet<ArrayIllustrationVisual> =
  new Set<ArrayIllustrationVisual>([
    'scan',
    'window',
    'bubble-sort',
    'selection-sort',
    'insertion-sort',
    'merge-sort',
    'quick-sort',
    'two-sum-pointers',
    'two-sum-map',
    'jump-reach',
    'max-product',
    'next-permutation',
    'stock-profit',
    'rotate',
    'histogram',
    'majority-vote',
    'duplicate-missing',
    'duplicate-cycle',
    'intersection',
    'merge-arrays',
    'move-zeros',
    'dedupe',
    'reverse',
    'prefix-suffix',
    'container-water',
    'rain-water',
  ]);

interface ProblemIllustrationField {
  label: string;
  value: string;
}

export interface ProblemIllustrationModel {
  kind: ProblemIllustrationKind;
  arrayVisual: ArrayIllustrationVisual;
  label: string;
  detail: string;
  values: string[];
  secondaryValues: string[];
  grid: string[][];
  edges: Array<readonly [string, string]>;
  fields: ProblemIllustrationField[];
  hints: readonly [string, string, string];
  target?: string;
  windowSize?: number;
  maxWindowSum?: boolean;
  stringVisual?:
    | 'anagram'
    | 'isomorphic'
    | 'common-prefix'
    | 'unique-substring'
    | 'min-window'
    | 'min-remove-parentheses'
    | 'min-add-parentheses'
    | 'word-break'
    | 'word-wrap';
  stringPair?: readonly [string, string];
  stringWords?: readonly string[];
  stringText?: string;
  wrapWidth?: number;
  cooldown?: number;
  cycleAt?: number;
}

const STRING_VISUAL_LABELS: Record<
  NonNullable<ProblemIllustrationModel['stringVisual']>,
  string
> = {
  anagram: 'Anagram tally',
  isomorphic: 'Isomorphic map',
  'common-prefix': 'Common prefix',
  'unique-substring': 'Longest unique span',
  'min-window': 'Minimum covering window',
  'min-remove-parentheses': 'Remove unmatched brackets',
  'min-add-parentheses': 'Add missing brackets',
  'word-break': 'Reachable dictionary cuts',
  'word-wrap': 'Minimum cost line breaks',
};

interface ProblemIllustrationSource {
  id: string;
  title: string;
  tags: readonly string[];
  input: unknown;
}

const SEQUENCE_KEYS = [
  'nums',
  'numbers',
  'arr',
  'array',
  'values',
  'heights',
  'height',
  'prices',
  'temperatures',
  'coins',
  'candidates',
  'weights',
  'stones',
  'ratings',
  'gas',
  'cost',
  'tasks',
  'people',
  'list',
  'head',
  'nums1',
  'arr1',
  'array1',
  'left',
  'first',
  'a',
] as const;

const SECONDARY_SEQUENCE_KEYS = [
  'nums2',
  'arr2',
  'array2',
  'right',
  'second',
  'other',
  'b',
] as const;

const GRID_KEYS = ['grid', 'matrix', 'mat', 'board', 'maze', 'image', 'rooms', 'heights'] as const;
const EDGE_KEYS = [
  'edges',
  'connections',
  'prerequisites',
  'times',
  'tickets',
  'roads',
  'flights',
] as const;
const TARGET_KEYS = [
  'target',
  'key',
  'goal',
  'needle',
  'word',
  'amount',
  'sum',
  'destination',
] as const;

/** A bare `_` or `·` slot between brackets/commas — briefs pad arrays with them. */
const PLACEHOLDER_SLOT = /(?<=[[,]\s*)[_·](?=\s*[,\]])/g;

/**
 * Parse one `[...]` fragment. A placeholder-padded array (`[1,2,3,_,_,_]`, the
 * merge-arrays shape) is not JSON; dropping it shifted every later fragment
 * up, so the second array was drawn as the first. Placeholders read as null.
 */
function parseArrayFragment(slice: string): unknown[] | null {
  const unpadded = slice.replace(PLACEHOLDER_SLOT, 'null');
  // Briefs also write Python-style single quotes (`['A','B']`), which strict
  // JSON rejects; Task Scheduler then drew "[", "'", "A"… as tasks.
  const doubleQuoted = unpadded.replace(/'((?:\\.|[^'\\])*)'/g, (_match, body: string) =>
    JSON.stringify(body),
  );
  for (const candidate of [slice, unpadded, doubleQuoted]) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Prose that only looks like an array; try the placeholder form next.
    }
  }
  return null;
}

function jsonArrayFragments(value: string): unknown[][] {
  const arrays: unknown[][] = [];
  let start = -1;
  let depth = 0;

  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === '[') {
      if (depth === 0) start = index;
      depth += 1;
      continue;
    }
    if (value[index] !== ']' || depth === 0) continue;
    depth -= 1;
    if (depth !== 0 || start < 0) continue;
    const parsed = parseArrayFragment(value.slice(start, index + 1));
    if (parsed) arrays.push(parsed);
    start = -1;
  }

  return arrays;
}

function parseInput(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (/^[{[]/.test(trimmed)) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Static briefs may append explanatory prose after a JSON-shaped input.
    }
  }
  return jsonArrayFragments(trimmed)[0] ?? value;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  const parsed = parseInput(value);
  return isRecord(parsed) ? (parsed as Record<string, unknown>) : null;
}

function stringPairFrom(value: unknown): readonly [string, string] | undefined {
  const record = asRecord(value);
  if (typeof record?.s === 'string' && typeof record?.t === 'string') {
    return [record.s, record.t];
  }
  if (typeof value !== 'string') return undefined;
  const match = value.match(
    /^\s*s\s*=\s*("(?:\\.|[^"\\])*")\s*,\s*t\s*=\s*("(?:\\.|[^"\\])*")\s*$/,
  );
  if (!match) return undefined;
  try {
    return [JSON.parse(match[1]!), JSON.parse(match[2]!)];
  } catch {
    return undefined;
  }
}

function shortValue(value: unknown): string {
  if (value === null) return '∅';
  if (value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'T' : 'F';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 5 ? `${trimmed.slice(0, 4)}…` : trimmed || '""';
  }
  if (typeof value === 'number') {
    const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
    return text.length > 5 ? `${text.slice(0, 4)}…` : text;
  }
  return '•';
}

function recordValue(record: Record<string, unknown> | null, keys: readonly string[]): unknown {
  if (!record) return undefined;
  for (const key of keys) {
    if (record[key] !== undefined) return record[key];
  }
  return undefined;
}

function primitiveSequence(value: unknown): string[] {
  const parsed = parseInput(value);
  if (typeof parsed === 'string') return [...parsed].slice(0, 10);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((entry) => entry === null || ['string', 'number', 'boolean'].includes(typeof entry))
    .slice(0, 10)
    .map(shortValue);
}

function sequenceFrom(value: unknown, kind: ProblemIllustrationKind): string[] {
  const parsed = parseInput(value);
  if (kind === 'sliding-window' || kind === 'string') {
    if (typeof parsed === 'string') return [...parsed];
    const record = asRecord(parsed);
    const text = recordValue(record, ['s', 'text', 'string', 'word', 'haystack']);
    if (typeof text === 'string') return [...text];
    const candidate = Array.isArray(parsed) ? parsed : recordValue(record, SEQUENCE_KEYS);
    if (
      Array.isArray(candidate) &&
      candidate.every(
        (entry) => entry === null || ['string', 'number', 'boolean'].includes(typeof entry),
      )
    ) {
      return candidate.map(shortValue);
    }
  }
  const direct = primitiveSequence(parsed);
  if (direct.length) return direct;

  const record = asRecord(parsed);
  const fromKnownKey = primitiveSequence(recordValue(record, SEQUENCE_KEYS));
  if (fromKnownKey.length) return fromKnownKey;

  return [];
}

function numericSequenceFrom(value: unknown, kind: ProblemIllustrationKind): string[] {
  const parsed = parseInput(value);
  const candidate = Array.isArray(parsed) ? parsed : recordValue(asRecord(parsed), SEQUENCE_KEYS);
  if (
    !Array.isArray(candidate) ||
    !candidate.every(
      (entry) =>
        (typeof entry === 'number' || typeof entry === 'string') &&
        String(entry).trim() !== '' &&
        Number.isFinite(Number(entry)),
    )
  ) {
    return sequenceFrom(value, kind);
  }
  return candidate.map((entry) => String(entry).trim());
}

function taskSequenceFrom(value: unknown, kind: ProblemIllustrationKind): string[] {
  const parsed = parseInput(value);
  const candidate = Array.isArray(parsed) ? parsed : recordValue(asRecord(parsed), SEQUENCE_KEYS);
  if (
    !Array.isArray(candidate) ||
    !candidate.every((entry) => typeof entry === 'string' && entry.trim() !== '')
  ) {
    return sequenceFrom(value, kind);
  }
  return candidate.map((entry) => entry.trim());
}

function secondarySequenceFrom(value: unknown): string[] {
  if (typeof value === 'string') {
    const [, secondary] = jsonArrayFragments(value);
    if (secondary) return primitiveSequence(secondary);
  }
  const record = asRecord(value);
  return primitiveSequence(recordValue(record, SECONDARY_SEQUENCE_KEYS));
}

function numericSecondarySequenceFrom(value: unknown): string[] {
  const candidate =
    typeof value === 'string'
      ? jsonArrayFragments(value)[1]
      : recordValue(asRecord(value), SECONDARY_SEQUENCE_KEYS);
  if (
    !Array.isArray(candidate) ||
    !candidate.every(
      (entry) =>
        (typeof entry === 'number' || typeof entry === 'string') &&
        String(entry).trim() !== '' &&
        Number.isFinite(Number(entry)),
    )
  ) {
    return secondarySequenceFrom(value);
  }
  return candidate.map((entry) => String(entry).trim());
}

function gridFrom(value: unknown): string[][] {
  const parsed = parseInput(value);
  const record = asRecord(parsed);
  const candidate = recordValue(record, GRID_KEYS) ?? parsed;
  if (!Array.isArray(candidate) || candidate.length === 0) return [];

  return candidate
    .slice(0, 6)
    .map((row) => {
      if (typeof row === 'string') return [...row].slice(0, 10).map(shortValue);
      if (!Array.isArray(row)) return [];
      return row.slice(0, 10).map(shortValue);
    })
    .filter((row) => row.length > 0);
}

function edgesFrom(value: unknown): Array<readonly [string, string]> {
  const parsed = parseInput(value);
  const record = asRecord(parsed);
  const candidate = recordValue(record, EDGE_KEYS) ?? (Array.isArray(parsed) ? parsed : undefined);
  if (!Array.isArray(candidate)) return [];

  return candidate
    .filter((edge) => Array.isArray(edge) && edge.length >= 2)
    .slice(0, 10)
    .map((edge) => [shortValue(edge[0]), shortValue(edge[1])] as const);
}

function intervalsFrom(value: unknown): string[][] {
  // `[1,3] [2,6] [8,10]` lists intervals as separate fragments; only the first
  // was read, so the picture fell back to its placeholder intervals.
  if (typeof value === 'string') {
    const fragments = jsonArrayFragments(value);
    if (fragments.length > 1 && fragments.every((entry) => entry.length === 2)) {
      return fragments.slice(0, 6).map((entry) => [shortValue(entry[0]), shortValue(entry[1])]);
    }
  }
  const parsed = parseInput(value);
  const record = asRecord(parsed);
  const candidate = recordValue(record, ['intervals', 'meetings', 'points']) ?? parsed;
  if (!Array.isArray(candidate)) return [];
  return candidate
    .filter((entry) => Array.isArray(entry) && entry.length >= 2)
    .slice(0, 6)
    .map((entry) => [shortValue(entry[0]), shortValue(entry[1])]);
}

function targetFrom(value: unknown): string | undefined {
  const target = recordValue(asRecord(value), TARGET_KEYS);
  return target === undefined ? undefined : shortValue(target);
}

function twoSumTargetFrom(value: unknown): string | undefined {
  const target = recordValue(asRecord(parseInput(value)), TARGET_KEYS);
  if (
    (typeof target === 'number' || typeof target === 'string') &&
    String(target).trim() !== '' &&
    Number.isFinite(Number(target))
  ) {
    return String(target).trim();
  }
  if (typeof value === 'string') {
    const match = value.match(/(?:→|(?:^|[·\s])(?:target|t)\s*=)\s*(-?\d+)(?:\s|$)/);
    if (match) return match[1];
  }
  return targetFrom(value);
}

function numberFrom(value: unknown, keys: readonly string[]): number | undefined {
  const candidate = recordValue(asRecord(value), keys);
  return typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : undefined;
}

function wrapWidthFrom(value: unknown): number | undefined {
  const width = numberFrom(value, ['maxWidth', 'width', 'w']);
  if (width !== undefined) return width;
  if (typeof value !== 'string') return undefined;
  const match = value.match(/(?:^|\s)(?:maxWidth|width|w)\s*=\s*(-?\d+)(?:\s|$)/);
  return match ? Number(match[1]) : undefined;
}

function fieldsFrom(value: unknown): ProblemIllustrationField[] {
  const record = asRecord(value);
  if (record) {
    return Object.entries(record)
      .filter(([, entry]) => !Array.isArray(entry) && typeof entry !== 'object')
      .slice(0, 4)
      .map(([label, entry]) => ({ label, value: shortValue(entry) }));
  }
  const parsed = parseInput(value);
  if (parsed !== undefined) return [{ label: 'input', value: shortValue(parsed) }];
  return [];
}

function includesAny(haystack: string, values: readonly string[]): boolean {
  return values.some((value) => haystack.includes(value));
}

function inferKind(source: ProblemIllustrationSource): ProblemIllustrationKind {
  const text = `${source.id} ${source.title} ${source.tags.join(' ')}`.toLowerCase();
  const tags = new Set(source.tags.map((tag) => tag.toLowerCase()));

  if (
    tags.has('grid') ||
    /\b(?:matrix|islands?|maze|sudoku)\b/.test(text) ||
    text.includes('word search')
  ) {
    return 'grid';
  }
  if (
    tags.has('tree') ||
    tags.has('trie') ||
    text.includes('binary tree') ||
    text.includes('binary search tree') ||
    /\b(?:bst|trie)\b/.test(text)
  ) {
    return 'tree';
  }
  if (tags.has('sliding-window') || text.includes('sliding window')) return 'sliding-window';
  if (tags.has('two-pointers') || text.includes('two pointer')) return 'two-pointers';
  if (tags.has('binary-search') || text.includes('binary search')) return 'binary-search';
  if (tags.has('intervals') || includesAny(text, ['interval', 'meeting room'])) return 'intervals';
  if (tags.has('linked-list') || text.includes('linked list')) return 'linked-list';
  if (tags.has('heap') || tags.has('priority-queue') || /\bheap\b/.test(text)) return 'heap';
  if (
    tags.has('graph') ||
    /\bgraph\b/.test(text) ||
    includesAny(text, ['network', 'course schedule'])
  ) {
    return 'graph';
  }
  if (tags.has('stack')) return 'stack';
  if (tags.has('queue')) return 'queue';
  if (tags.has('backtracking')) return 'backtracking';
  // The catalog seeds `dynamic-programming`; `dp` is the authored shorthand.
  if (tags.has('dynamic-programming') || tags.has('dp')) return 'dynamic-programming';
  if (tags.has('string')) return 'string';
  if (tags.has('array') || tags.has('sorting')) return 'array';
  if (gridFrom(source.input).length > 1) return 'grid';
  if (sequenceFrom(source.input, 'array').length > 1) return 'array';
  return 'generic';
}

function inferArrayVisual(source: ProblemIllustrationSource): ArrayIllustrationVisual {
  const text = `${source.id} ${source.title}`.toLowerCase();
  const has = (...terms: string[]) => terms.some((term) => text.includes(term));
  const tags = new Set(source.tags.map((tag) => tag.toLowerCase()));

  if (has('two-sum-sorted', 'two sum ii')) return 'two-sum-pointers';
  if (has('two-sum', 'two sum')) return 'two-sum-map';
  if (
    tags.has('sliding-window') ||
    has('sliding-window', 'max-subarray-sum-k', 'subarray-size-k', 'substring w/o repeat')
  ) {
    return 'window';
  }
  if (has('bubble-sort', 'bubble sort')) return 'bubble-sort';
  if (has('selection-sort', 'selection sort')) return 'selection-sort';
  if (has('insertion-sort', 'insertion sort')) return 'insertion-sort';
  if (has('merge-sort', 'merge sort')) return 'merge-sort';
  if (has('quick-sort', 'quick sort')) return 'quick-sort';
  if (has('duplicate-and-missing', 'duplicate and missing')) return 'duplicate-missing';
  if (has('duplicate-number', 'duplicate number')) return 'duplicate-cycle';
  if (has('intersection-of-two-sorted', 'intersection of two sorted')) return 'intersection';
  if (has('majority-element', 'majority element')) return 'majority-vote';
  if (has('jump-game', 'jump game')) return 'jump-reach';
  if (has('max-product-of-subarray', 'max product')) return 'max-product';
  if (has('max-profit-selling-stocks', 'max profit')) return 'stock-profit';
  if (has('max-rectangle-in-histogram', 'max rectangle in histogram')) return 'histogram';
  if (has('merge-two-sorted-arrays', 'merge two sorted')) return 'merge-arrays';
  if (has('move-all-zeros', 'move all zeros')) return 'move-zeros';
  if (has('remove-duplicates-in-place', 'remove duplicates in place')) return 'dedupe';
  if (has('read/write compaction')) return 'compact';
  if (has('next-permutation', 'next permutation')) return 'next-permutation';
  if (has('reverse-array', 'reverse array')) return 'reverse';
  if (has('rotate-array', 'rotate array')) return 'rotate';
  if (has('self-exclude-product', 'product except self')) return 'prefix-suffix';
  if (has('trap-most-water', 'container with most water')) return 'container-water';
  if (has('trap-rain-water', 'trapping rain water')) return 'rain-water';
  if (has('task-scheduler', 'task scheduler')) return 'task-schedule';
  return 'scan';
}

function kindLabel(kind: ProblemIllustrationKind): string {
  const labels: Record<ProblemIllustrationKind, string> = {
    grid: 'Grid map',
    'sliding-window': 'Sliding window',
    'two-pointers': 'Two pointers',
    'binary-search': 'Search range',
    array: 'Array',
    string: 'Character sequence',
    'linked-list': 'Linked list',
    tree: 'Tree',
    heap: 'Heap',
    graph: 'Graph',
    intervals: 'Intervals',
    stack: 'Stack',
    queue: 'Queue',
    'dynamic-programming': 'DP states',
    backtracking: 'Decision tree',
    generic: 'Problem inputs',
  };
  return labels[kind];
}

function arrayVisualLabel(visual: ArrayIllustrationVisual): string | undefined {
  const labels: Partial<Record<ArrayIllustrationVisual, string>> = {
    'two-sum-pointers': 'Two-pointer sum',
    'two-sum-map': 'Complement lookup',
    window: 'Sliding window',
    'bubble-sort': 'Adjacent swap',
    'selection-sort': 'Minimum selection',
    'insertion-sort': 'Sorted insertion',
    'merge-sort': 'Split and merge',
    'quick-sort': 'Pivot partition',
    'duplicate-missing': 'Duplicate and missing',
    'duplicate-cycle': 'Duplicate cycle',
    intersection: 'Sorted intersection',
    'majority-vote': 'Majority vote',
    'jump-reach': 'Reachable horizon',
    'max-product': 'Max/min product',
    'stock-profit': 'Buy and sell',
    'merge-arrays': 'Sorted merge',
    compact: 'Read/write compaction',
    'move-zeros': 'Zero compaction',
    dedupe: 'Unique compaction',
    'next-permutation': 'Next permutation',
    reverse: 'Endpoint swap',
    rotate: 'Cyclic rotation',
    'prefix-suffix': 'Prefix and suffix',
    'container-water': 'Water container',
    'rain-water': 'Trapped water',
    histogram: 'Histogram span',
    'task-schedule': 'Cooldown schedule',
  };
  return labels[visual];
}

function hintsFor(
  source: ProblemIllustrationSource,
  kind: ProblemIllustrationKind,
  windowSize: number | undefined,
  arrayVisual: ArrayIllustrationVisual,
): readonly [string, string, string] {
  const text = `${source.id} ${source.title} ${source.tags.join(' ')}`.toLowerCase();
  const has = (...terms: string[]) => terms.some((term) => text.includes(term));

  if (arrayVisual === 'histogram') {
    return ['push increasing bars', 'close a span on a drop', 'keep the best rectangle'];
  }
  if (arrayVisual === 'task-schedule') {
    return ['take the most frequent task', 'leave cooldown space', 'repeat until the queue clears'];
  }
  if (has('longest-substring-with-unique', 'longest substring with unique')) {
    return ['extend the right edge', 'jump past a repeat', 'keep the longest span'];
  }
  if (has('min-window-substring', 'min window substring')) {
    return ['count target letters', 'expand until covered', 'shrink to shortest'];
  }
  if (has('minimum-remove-to-make-valid-parentheses', 'minimum remove to make valid parentheses')) {
    return ['track unmatched opens', 'mark orphan closes', 'remove marked brackets'];
  }
  if (has('minimum-add-to-make-parentheses-valid', 'minimum add to make parentheses valid')) {
    return ['track unmatched opens', 'add before orphan closes', 'close leftover opens'];
  }
  if (
    source.id.toLowerCase() === 'prep-strings-word-break' ||
    source.title.trim().toLowerCase() === 'word break'
  ) {
    return ['seed cut 0', 'try reachable prefixes', 'match a dictionary word'];
  }
  if (
    source.id.toLowerCase() === 'prep-strings-word-wrap' ||
    source.title.trim().toLowerCase() === 'word wrap'
  ) {
    return ['try each line ending', 'square nonfinal slack', 'leave the last line free'];
  }

  if (kind === 'grid') {
    if (has('binary-search', 'sorted matrix')) {
      return ['start top-right', '← if too large', '↓ if too small'];
    }
    if (has('bfs', 'shortest', 'distance')) {
      return ['mark the start', 'visit 4-neighbors', 'expand by level'];
    }
    if (has('word search', 'backtracking')) {
      return ['match this cell', 'try 4-neighbors', 'unmark on return'];
    }
    return ['scan each cell', 'follow neighbors', 'mark visited'];
  }
  if (kind === 'sliding-window') {
    return ['add right value', `keep ${windowSize ?? 'k'} cells`, 'remove left value'];
  }
  if (kind === 'two-pointers')
    return ['compare both ends', 'move one pointer', 'stop when they meet'];
  if (kind === 'binary-search') return ['set low + high', 'inspect midpoint', 'discard one half'];
  if (kind === 'string' && has('is-anagram', 'is anagram')) {
    return ['check equal lengths', 'add s, subtract t', 'verify every count is zero'];
  }
  if (kind === 'string' && has('is-isomorphic', 'is isomorphic')) {
    return ['walk paired positions', 'check both maps', 'reject any conflict'];
  }
  if (kind === 'string' && has('longest-common-prefix', 'longest common prefix')) {
    return ['compare each column', 'stop at a mismatch', 'return the shared prefix'];
  }
  if (kind === 'string') return ['read each character', 'track its position', 'update the answer'];
  if (kind === 'linked-list') {
    if (has('cycle')) return ['slow moves 1', 'fast moves 2', 'meeting means cycle'];
    return ['keep the head', 'follow next', 'rewire carefully'];
  }
  if (kind === 'heap') return ['best item at root', 'remove or insert', 'restore heap order'];
  if (kind === 'tree') return ['start at root', 'visit both children', 'combine results'];
  if (kind === 'graph') {
    if (has('topological', 'course schedule')) {
      return ['take indegree 0', 'remove the node', 'unlock neighbors'];
    }
    if (has('shortest', 'dijkstra'))
      return ['take closest node', 'relax each edge', 'repeat until done'];
    if (has('bfs')) return ['visit one level', 'enqueue neighbors', 'mark seen early'];
    return ['choose a start', 'follow edges', 'avoid revisits'];
  }
  if (kind === 'intervals') return ['sort by start', 'check overlap', 'merge or keep'];
  if (kind === 'stack') return ['push onto top', 'peek at top', 'pop from top'];
  if (kind === 'queue') return ['remove the front', 'process the item', 'add at the rear'];
  if (kind === 'dynamic-programming')
    return ['set base cases', 'reuse solved states', 'store this answer'];
  if (kind === 'backtracking') return ['choose', 'explore', 'undo'];
  if (kind === 'array') {
    const arrayHints: Partial<Record<ArrayIllustrationVisual, readonly [string, string, string]>> =
      {
        'two-sum-map': ['read a value', 'look up its complement', 'return the matching pair'],
        window: [
          'grow the right edge',
          `keep ${windowSize ?? 'k'} values`,
          'release the left edge',
        ],
        'bubble-sort': ['compare neighbors', 'swap an inversion', 'shrink the unsorted end'],
        'selection-sort': ['scan the suffix', 'remember the minimum', 'place it in front'],
        'insertion-sort': ['take the next key', 'shift larger values', 'insert into the prefix'],
        'merge-sort': ['split into runs', 'compare run fronts', 'merge in order'],
        'quick-sort': ['choose a pivot', 'partition both sides', 'recurse on each side'],
        'duplicate-missing': ['XOR all values', 'split on one set bit', 'identify both answers'],
        'duplicate-cycle': ['follow next indices', 'meet two speeds', 'locate the entry'],
        intersection: ['advance the smaller value', 'keep equal values', 'stop when one row ends'],
        'majority-vote': ['keep a candidate', 'cancel a mismatch', 'return the survivor'],
        'jump-reach': ['read this jump', 'extend the horizon', 'fail if it stops moving'],
        'max-product': ['track max and min', 'swap on a negative', 'extend the best product'],
        'stock-profit': ['remember the lowest buy', 'test each sell', 'keep the best gain'],
        'merge-arrays': [
          'compare both backs',
          'write the larger last',
          'copy what the second array has left',
        ],
        compact: ['read every value', 'write survivors forward', 'leave extras at the end'],
        'move-zeros': [
          'read every value',
          'write nonzero values forward',
          'leave zeroes at the end',
        ],
        dedupe: ['read the next value', 'write a new value once', 'skip equal repeats'],
        'next-permutation': ['find the pivot', 'swap its successor', 'reverse the suffix'],
        reverse: ['point at both ends', 'swap the pair', 'move inward'],
        rotate: ['split at the shift', 'move the tail first', 'preserve every value'],
        'prefix-suffix': ['build left products', 'sweep right products', 'combine at each index'],
        'container-water': ['start at both walls', 'measure the shorter wall', 'move it inward'],
        'rain-water': ['track left/right walls', 'fill below the lower wall', 'advance that side'],
      };
    return arrayHints[arrayVisual] ?? ['scan an index', 'update the state', 'keep the invariant'];
  }
  return ['read the inputs', 'apply the rule', 'return the result'];
}

function inferStringVisual(
  source: ProblemIllustrationSource,
  kind: ProblemIllustrationKind,
): ProblemIllustrationModel['stringVisual'] {
  const name = `${source.id} ${source.title}`.toLowerCase();
  if (
    name.includes('minimum-remove-to-make-valid-parentheses') ||
    name.includes('minimum remove to make valid parentheses')
  )
    return 'min-remove-parentheses';
  if (
    name.includes('minimum-add-to-make-parentheses-valid') ||
    name.includes('minimum add to make parentheses valid')
  )
    return 'min-add-parentheses';
  if (name.includes('min-window-substring') || name.includes('min window substring'))
    return 'min-window';
  if (
    source.id.toLowerCase() === 'prep-strings-word-break' ||
    source.title.trim().toLowerCase() === 'word break'
  )
    return 'word-break';
  if (
    source.id.toLowerCase() === 'prep-strings-word-wrap' ||
    source.title.trim().toLowerCase() === 'word wrap'
  )
    return 'word-wrap';
  if (
    name.includes('longest-substring-with-unique') ||
    name.includes('longest substring with unique')
  )
    return 'unique-substring';
  if (kind !== 'string') return undefined;
  if (name.includes('is-anagram') || name.includes('is anagram')) return 'anagram';
  if (name.includes('is-isomorphic') || name.includes('is isomorphic')) return 'isomorphic';
  if (name.includes('longest-common-prefix') || name.includes('longest common prefix'))
    return 'common-prefix';
  return undefined;
}

export function buildProblemIllustration(
  source: ProblemIllustrationSource,
): ProblemIllustrationModel {
  const kind = inferKind(source);
  const arrayVisual = inferArrayVisual(source);
  const windowName = `${source.id} ${source.title}`.toLowerCase();
  const maxWindowSum =
    arrayVisual === 'window' &&
    (windowName.includes('max-subarray-sum') ||
      windowName.includes('max-sum-of-subarray') ||
      windowName.includes('maximum sum window') ||
      windowName.includes('max sum window'));
  const stringVisual = inferStringVisual(source, kind);
  const stringInput = asRecord(source.input);
  const parsedStringInput = parseInput(source.input);
  const stringText =
    stringVisual === 'unique-substring' ||
    stringVisual === 'min-remove-parentheses' ||
    stringVisual === 'min-add-parentheses' ||
    stringVisual === 'word-break'
      ? typeof stringInput?.s === 'string'
        ? stringInput.s
        : typeof parsedStringInput === 'string'
          ? parsedStringInput
          : undefined
      : undefined;
  const stringPair: readonly [string, string] | undefined =
    stringVisual === 'anagram' || stringVisual === 'isomorphic' || stringVisual === 'min-window'
      ? stringPairFrom(source.input)
      : undefined;
  const wordsCandidate =
    stringVisual === 'word-break'
      ? recordValue(stringInput, ['wordDict', 'dictionary', 'words'])
      : stringVisual === 'word-wrap'
        ? Array.isArray(parsedStringInput)
          ? parsedStringInput
          : recordValue(stringInput, ['words'])
        : Array.isArray(parsedStringInput)
          ? parsedStringInput
          : recordValue(stringInput, ['strs', 'words', 'strings']);
  const stringWords =
    (stringVisual === 'common-prefix' ||
      stringVisual === 'word-break' ||
      stringVisual === 'word-wrap') &&
    Array.isArray(wordsCandidate) &&
    wordsCandidate.every((word) => typeof word === 'string')
      ? (wordsCandidate as string[])
      : undefined;
  const windowSize = numberFrom(source.input, ['k', 'windowSize', 'window', 'size']);
  const wrapWidth = stringVisual === 'word-wrap' ? wrapWidthFrom(source.input) : undefined;
  const intervalRows = kind === 'intervals' ? intervalsFrom(source.input) : [];
  const grid = kind === 'grid' ? gridFrom(source.input) : intervalRows;
  const rawValues =
    stringText !== undefined
      ? [...stringText]
      : stringPair
        ? [...stringPair[0]]
        : stringWords
          ? stringWords
          : arrayVisual === 'task-schedule'
            ? taskSequenceFrom(source.input, kind)
            : NUMERIC_ARRAY_VISUALS.has(arrayVisual)
              ? numericSequenceFrom(source.input, kind)
              : sequenceFrom(source.input, kind);
  const rawSecondaryValues = stringPair
    ? [...stringPair[1]]
    : arrayVisual === 'intersection' || arrayVisual === 'merge-arrays'
      ? numericSecondarySequenceFrom(source.input)
      : secondarySequenceFrom(source.input);
  const edges = kind === 'graph' ? edgesFrom(source.input) : [];
  const target =
    arrayVisual === 'two-sum-pointers' || arrayVisual === 'two-sum-map'
      ? twoSumTargetFrom(source.input)
      : targetFrom(source.input);
  const cooldown =
    arrayVisual === 'task-schedule' ? numberFrom(source.input, ['n', 'cooldown']) : undefined;
  const firstArrayLength = numberFrom(source.input, ['m']);
  const secondArrayLength = numberFrom(source.input, ['n']);
  const values =
    arrayVisual === 'merge-arrays' && firstArrayLength !== undefined
      ? rawValues.slice(0, firstArrayLength)
      : rawValues;
  const secondaryValues =
    arrayVisual === 'merge-arrays' && secondArrayLength !== undefined
      ? rawSecondaryValues.slice(0, secondArrayLength)
      : rawSecondaryValues;
  const cycleAt = numberFrom(source.input, ['pos', 'cycleAt', 'cycle', 'tail']);
  let maxGridCols = 0;
  if (grid.length > 0) {
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]!.length > maxGridCols) maxGridCols = grid[i]!.length;
    }
  }
  let edgeNodeCount = 0;
  if (edges.length > 0) {
    const nodeSet = new Set<string>();
    for (let i = 0; i < edges.length; i++) {
      nodeSet.add(edges[i]![0]);
      nodeSet.add(edges[i]![1]);
    }
    edgeNodeCount = nodeSet.size;
  }
  const count =
    stringText !== undefined
      ? countLabel([...stringText].length, 'character')
      : stringPair
        ? `${stringPair[0].length} in s · ${stringPair[1].length} in t`
        : stringWords
          ? countLabel(stringWords.length, 'word')
          : grid.length > 0
            ? `${grid.length} × ${maxGridCols}`
            : edges.length > 0
              ? countLabel(edgeNodeCount, 'node')
              : values.length > 0
                ? countLabel(values.length, kind === 'string' ? 'character' : 'value')
                : 'visual guide';
  const detail = target
    ? `${count} · target ${target}`
    : wrapWidth !== undefined
      ? `${count} · width ${wrapWidth}`
      : count;

  return {
    kind,
    arrayVisual,
    label: stringVisual
      ? STRING_VISUAL_LABELS[stringVisual]
      : (arrayVisualLabel(arrayVisual) ?? kindLabel(kind)),
    detail,
    values,
    secondaryValues,
    grid,
    edges,
    fields: fieldsFrom(source.input),
    hints: hintsFor(source, kind, windowSize, arrayVisual),
    ...(target ? { target } : {}),
    ...(windowSize !== undefined ? { windowSize } : {}),
    ...(maxWindowSum ? { maxWindowSum } : {}),
    ...(stringVisual ? { stringVisual } : {}),
    ...(stringPair ? { stringPair } : {}),
    ...(stringWords ? { stringWords } : {}),
    ...(stringText !== undefined ? { stringText } : {}),
    ...(wrapWidth !== undefined ? { wrapWidth } : {}),
    ...(cooldown !== undefined ? { cooldown } : {}),
    ...(cycleAt !== undefined ? { cycleAt } : {}),
  };
}
