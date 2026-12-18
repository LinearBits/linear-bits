/**
 * Authored comparator arithmetic, tie-guards, and complete answer-set
 * enumerators for `generate-runner-cases.mts`.
 */
import type { RunnerJsonValue } from '@/core/types';
// The simulators' own enumerators, so the private judge case and the published
// one-of cases come from one source of truth.
import { balancedBsts as sortedArrayBsts } from '@linear-anim/animations/src/imported/prepSimulators/problems/convert-sorted-array-to-bst';
import { balancedBsts as sortedListBsts } from '@linear-anim/animations/src/imported/prepSimulators/problems/convert-sorted-linked-list-to-bst';
import { validAnswers as customSortAnswers } from '@linear-anim/animations/src/imported/prepSimulators/problems/custom-sort-string';
import { validAnswers as happyStringAnswers } from '@linear-anim/animations/src/imported/prepSimulators/problems/longest-happy-string';

function isPlainRecord(value: unknown): value is Record<string, RunnerJsonValue> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Field readers. Every one returns an empty/zero value rather than throwing when
 * an input is not the shape the authored comparator was written against: the
 * guard or enumerator that gets an empty list then declines, and the problem is
 * skipped instead of graded on a misread input.
 */
function readField(input: RunnerJsonValue, key: string): RunnerJsonValue | undefined {
  return isPlainRecord(input) ? input[key] : undefined;
}

export function readArray(input: RunnerJsonValue, key: string): RunnerJsonValue[] {
  const value = readField(input, key);
  return Array.isArray(value) ? value : [];
}

export function readCount(input: RunnerJsonValue, key: string): number {
  const value = readField(input, key);
  return typeof value === 'number' && Number.isInteger(value) ? value : 0;
}

export function readText(input: RunnerJsonValue, key: string): string | null {
  const value = readField(input, key);
  return typeof value === 'string' ? value : null;
}

export function loadBalancerAnswerFormats(input: RunnerJsonValue): RunnerJsonValue[] | null {
  const initial = readField(input, 'servers');
  const ops = readField(input, 'ops');
  if (
    !Array.isArray(initial) ||
    !initial.every((server) => typeof server === 'string') ||
    !Array.isArray(ops)
  )
    return null;
  const servers = [...initial] as string[];
  const names: RunnerJsonValue[] = [];
  const go: RunnerJsonValue[] = [];
  let cursor = 0;
  for (const op of ops) {
    if (!isPlainRecord(op)) return null;
    if (op.kind === 'next') {
      if (servers.length === 0) {
        names.push(null);
        go.push(['', false]);
      } else {
        const server = servers[cursor]!;
        names.push(server);
        go.push([server, true]);
        cursor = (cursor + 1) % servers.length;
      }
    } else if (op.kind === 'add' && typeof op.server === 'string') {
      if (!servers.includes(op.server)) servers.push(op.server);
    } else if (op.kind === 'remove' && typeof op.server === 'string') {
      const at = servers.indexOf(op.server);
      if (at < 0) continue;
      servers.splice(at, 1);
      if (at < cursor) cursor--;
      if (cursor >= servers.length) cursor = 0;
    } else {
      return null;
    }
  }
  return [names, go];
}

export function phoneDirectoryAnswerFormats(input: RunnerJsonValue): RunnerJsonValue[] | null {
  const ops = readField(input, 'ops');
  if (!Array.isArray(ops)) return null;
  const contacts = new Map<string, string>();
  const plain: RunnerJsonValue[] = [];
  const go: RunnerJsonValue[] = [];
  for (const op of ops) {
    if (!isPlainRecord(op)) return null;
    if (op.kind === 'add' && typeof op.number === 'string' && typeof op.name === 'string') {
      if (contacts.has(op.number)) return null;
      contacts.set(op.number, op.name);
    } else if (op.kind === 'lookup' && typeof op.number === 'string') {
      const name = contacts.get(op.number);
      plain.push(name ?? null);
      go.push([name ?? '', name !== undefined]);
    } else if (op.kind === 'suggest' && typeof op.prefix === 'string') {
      const names = [...contacts]
        .filter(([number]) => number.startsWith(op.prefix as string))
        .map(([, name]) => name);
      plain.push(names);
      go.push(names);
    } else {
      return null;
    }
  }
  return [plain, go];
}

const MAX_RANDOM_CHOICES = 200;

/** Every value a uniform pick from the inclusive range between `a` and `b` can return. */
export function rangeValues(a: number, b: number): number[] | null {
  const low = Math.min(a, b);
  const size = Math.max(a, b) - low + 1;
  if (size > MAX_RANDOM_CHOICES) return null;
  return Array.from({ length: size }, (_, offset) => low + offset);
}

/** The values in [0, maxVal] that `blocked` leaves free, or `[-1]` when none is. */
export function freeValues(maxVal: number, blocked: readonly RunnerJsonValue[]): number[] | null {
  if (maxVal < 0) return [-1];
  const taken = new Set(blocked.filter((value): value is number => typeof value === 'number'));
  const free = rangeValues(0, maxVal)?.filter((value) => !taken.has(value));
  if (!free) return null;
  return free.length > 0 ? free : [-1];
}

/**
 * Work caps for the simulator enumerators, which walk every answer: `s` has up to
 * |s|! arrangements, and happy strings and balanced BSTs grow exponentially. An
 * input past a cap declines instead of being walked; one under it can still
 * decline on MAX_EXPECTED_JSON when its answer set is large.
 */
const MAX_CUSTOM_SORT_LETTERS = 8;
const MAX_HAPPY_STRING_LETTERS = 12;
const MAX_BALANCED_BST_VALUES = 8;

export function customSortOptions(input: RunnerJsonValue): string[] | null {
  const order = readText(input, 'order');
  const s = readText(input, 's');
  if (order === null || s === null || s.length > MAX_CUSTOM_SORT_LETTERS) return null;
  if (!/^[a-z]*$/.test(order) || !/^[a-z]*$/.test(s)) return null;
  if (new Set(order).size !== order.length) return null;
  return customSortAnswers({ order, s });
}

export function happyStringOptions(input: RunnerJsonValue): string[] | null {
  const [a, b, c] = ['a', 'b', 'c'].map((key) => readField(input, key));
  const isCount = (value: RunnerJsonValue | undefined): value is number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  if (!isCount(a) || !isCount(b) || !isCount(c)) return null;
  if (a + b + c > MAX_HAPPY_STRING_LETTERS) return null;
  return happyStringAnswers({ a, b, c });
}

/** Every balanced BST over a strictly increasing integer field; a missing field declines. */
function balancedBstOptions(
  input: RunnerJsonValue,
  key: string,
  enumerate: (sorted: number[]) => RunnerJsonValue[],
): RunnerJsonValue[] | null {
  const values = readField(input, key);
  if (!Array.isArray(values) || values.length > MAX_BALANCED_BST_VALUES) return null;
  if (!values.every((value) => typeof value === 'number' && Number.isSafeInteger(value))) {
    return null;
  }
  const sorted = values as number[];
  if (sorted.some((value, index) => index > 0 && sorted[index - 1]! >= value)) return null;
  return enumerate(sorted);
}

export function sortedArrayBstOptions(input: RunnerJsonValue): RunnerJsonValue[] | null {
  return balancedBstOptions(input, 'nums', sortedArrayBsts);
}

export function sortedListBstOptions(input: RunnerJsonValue): RunnerJsonValue[] | null {
  return balancedBstOptions(input, 'list', sortedListBsts);
}

function descendingCounts(items: readonly RunnerJsonValue[]): number[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = JSON.stringify(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.values()].sort((left, right) => right - left);
}

/** The top k are a SET only when the kth rank does not tie with the (k+1)th. */
export function topKIsUnique(items: readonly RunnerJsonValue[], k: number): boolean {
  if (items.length === 0 || k <= 0) return false;
  const counts = descendingCounts(items);
  if (k >= counts.length) return k === counts.length;
  return counts[k - 1]! > counts[k]!;
}

function squaredDistance(point: RunnerJsonValue): number | null {
  if (!Array.isArray(point) || point.length !== 2) return null;
  const [x, y] = point;
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  return x * x + y * y;
}

export function kClosestIsUnique(points: readonly RunnerJsonValue[], k: number): boolean {
  if (points.length === 0 || k <= 0) return false;
  const distances = points.map(squaredDistance);
  if (distances.some((distance) => distance === null)) return false;
  const sorted = (distances as number[]).slice().sort((left, right) => left - right);
  if (k >= sorted.length) return k === sorted.length;
  return sorted[k - 1]! < sorted[k]!;
}

export function mostCommonCostIsUnique(books: readonly RunnerJsonValue[]): boolean {
  if (books.length === 0) return false;
  const costs = books.map((book) => readField(book, 'cost'));
  if (costs.some((cost) => typeof cost !== 'number')) return false;
  const counts = descendingCounts(costs as RunnerJsonValue[]);
  return counts.length === 1 || counts[0]! > counts[1]!;
}

/** Every index strictly greater than both neighbours (out-of-range counts as -∞). */
export function peakIndices(values: readonly RunnerJsonValue[]): number[] | null {
  if (values.length === 0) return null;
  if (values.some((value) => typeof value !== 'number')) return null;
  const nums = values as number[];
  const peaks = nums
    .map((_, index) => index)
    .filter(
      (index) =>
        (index === 0 || nums[index]! > nums[index - 1]!) &&
        (index === nums.length - 1 || nums[index]! > nums[index + 1]!),
    );
  return peaks.length > 0 ? peaks : null;
}

/** Guards the O(n²) enumerators below; samples are far under it. */
const MAX_ENUMERATED_STRING = 400;

export function longestPalindromes(text: string | null): string[] | null {
  if (text === null || text.length > MAX_ENUMERATED_STRING) return null;
  if (text.length === 0) return [''];
  let best = 0;
  const found = new Set<string>();
  for (let start = 0; start < text.length; start += 1) {
    for (let end = start + 1; end <= text.length; end += 1) {
      const slice = text.slice(start, end);
      if (slice.length < best) continue;
      if (slice !== [...slice].reverse().join('')) continue;
      if (slice.length > best) {
        best = slice.length;
        found.clear();
      }
      found.add(slice);
    }
  }
  return found.size > 0 ? [...found] : null;
}

/**
 * True when exactly one set of distinct positive even numbers of the largest
 * possible size sums to `finalSum` (an odd or non-positive sum has the single
 * answer []). Halving turns it into distinct positive integers summing to m:
 * the largest size k is the biggest with 1+…+k ≤ m, and the sets are counted by
 * brute force over that size.
 */
export function maximalEvenSplitIsUnique(finalSum: number): boolean {
  if (finalSum <= 0 || finalSum % 2 !== 0) return true;
  const m = finalSum / 2;
  let k = 0;
  while (((k + 1) * (k + 2)) / 2 <= m) k += 1;
  if (m > 400) return false;
  let count = 0;
  const walk = (next: number, left: number, remaining: number): void => {
    if (count > 1) return;
    if (left === 0) {
      if (remaining === 0) count += 1;
      return;
    }
    for (let value = next; value <= remaining; value += 1) {
      // The smallest sum still reachable from here is value + (value+1) + …
      if (left * value + (left * (left - 1)) / 2 > remaining) break;
      walk(value + 1, left - 1, remaining - value);
    }
  };
  walk(1, k, m);
  return count === 1;
}

const MAX_ENUMERATED_ORDERS = 64;

/**
 * Every order of the words' distinct letters that is consistent with their
 * sorted order. `[""]` when the words contradict themselves (a longer word
 * before its own prefix, or a precedence cycle); declines past
 * MAX_ENUMERATED_ORDERS.
 */
export function alienLetterOrders(rawWords: readonly RunnerJsonValue[]): RunnerJsonValue[] | null {
  const words = rawWords.filter((word): word is string => typeof word === 'string');
  if (words.length !== rawWords.length) return null;
  const letters = [...new Set(words.join(''))].sort();
  const after = new Map<string, Set<string>>(letters.map((letter) => [letter, new Set()]));
  for (let index = 0; index + 1 < words.length; index += 1) {
    const [left, right] = [words[index]!, words[index + 1]!];
    const at = [...left].findIndex((ch, k) => k < right.length && ch !== right[k]);
    if (at === -1) {
      if (left.length > right.length) return [''];
      continue;
    }
    after.get(left[at]!)!.add(right[at]!);
  }
  const indegree = new Map(letters.map((letter) => [letter, 0]));
  for (const targets of after.values()) {
    for (const target of targets) indegree.set(target, indegree.get(target)! + 1);
  }
  const orders: string[] = [];
  const order: string[] = [];
  const walk = (): boolean => {
    if (order.length === letters.length) {
      orders.push(order.join(''));
      return orders.length <= MAX_ENUMERATED_ORDERS;
    }
    for (const letter of letters) {
      if (indegree.get(letter) !== 0 || order.includes(letter)) continue;
      order.push(letter);
      for (const target of after.get(letter)!) indegree.set(target, indegree.get(target)! - 1);
      const keepGoing = walk();
      for (const target of after.get(letter)!) indegree.set(target, indegree.get(target)! + 1);
      order.pop();
      if (!keepGoing) return false;
    }
    return true;
  };
  if (!walk()) return null;
  return orders.length > 0 ? orders : [''];
}

const MAX_ENUMERATED_PATHS = 64;

/**
 * Every shortest path from `src` to `dst` in an unweighted graph given as
 * adjacency lists, walked over the BFS layer DAG. `[null]` when `dst` cannot be
 * reached (what the reference returns); declines past MAX_ENUMERATED_PATHS.
 */
export function allShortestPaths(
  rawAdj: readonly RunnerJsonValue[],
  src: number,
  dst: number,
): RunnerJsonValue[] | null {
  const adj = rawAdj.map((row) => (Array.isArray(row) ? row.map(Number) : []));
  const n = adj.length;
  if (src < 0 || src >= n || dst < 0 || dst >= n) return null;
  const dist = new Array<number>(n).fill(-1);
  dist[src] = 0;
  const queue = [src];
  for (let head = 0; head < queue.length; head += 1) {
    const node = queue[head]!;
    for (const next of adj[node] ?? []) {
      if (next < 0 || next >= n || dist[next] !== -1) continue;
      dist[next] = dist[node]! + 1;
      queue.push(next);
    }
  }
  if (dist[dst] === -1) return [null];
  const paths: number[][] = [];
  const walk = (node: number, path: number[]): boolean => {
    if (node === dst) {
      paths.push([...path]);
      return paths.length <= MAX_ENUMERATED_PATHS;
    }
    for (const next of adj[node] ?? []) {
      if (dist[next] !== dist[node]! + 1 || dist[next]! > dist[dst]!) continue;
      path.push(next);
      const keepGoing = walk(next, path);
      path.pop();
      if (!keepGoing) return false;
    }
    return true;
  };
  return walk(src, [src]) ? paths : null;
}

const MAX_ENUMERATED_WRAP_WORDS = 14;

/**
 * Every line split of `words` whose non-last lines have the minimum summed
 * squared slack. A word wider than the line admits no wrap, so `null` (what the
 * reference returns) is the only answer; an empty list is likewise `null`.
 */
export function minimumCostWraps(
  rawWords: readonly RunnerJsonValue[],
  maxWidth: number,
): RunnerJsonValue[] | null {
  const words = rawWords.filter((word): word is string => typeof word === 'string');
  if (words.length !== rawWords.length || !(maxWidth > 0)) return null;
  if (words.length === 0 || words.some((word) => word.length > maxWidth)) return [null];
  if (words.length > MAX_ENUMERATED_WRAP_WORDS) return null;
  let best = Number.POSITIVE_INFINITY;
  let found: string[][] = [];
  const walk = (start: number, lines: string[], cost: number) => {
    if (cost > best) return;
    if (start === words.length) {
      if (cost < best) {
        best = cost;
        found = [];
      }
      found.push([...lines]);
      return;
    }
    let length = -1;
    for (let end = start; end < words.length; end += 1) {
      length += words[end]!.length + 1;
      if (length > maxWidth) break;
      const last = end === words.length - 1;
      const slack = maxWidth - length;
      lines.push(words.slice(start, end + 1).join(' '));
      walk(end + 1, lines, cost + (last ? 0 : slack * slack));
      lines.pop();
    }
  };
  walk(0, [], 0);
  return found.length > 0 ? found : null;
}

const MAX_ENUMERATED_REMOVAL_STATES = 20_000;

function isBalancedParens(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth += 1;
    else if (ch === ')' && --depth < 0) return false;
  }
  return depth === 0;
}

/**
 * Every balanced string reachable by deleting the fewest parentheses (letters
 * stay). Breadth-first over deletion count, so the first level holding a
 * balanced string is the minimum; declines when the frontier grows too large.
 */
export function minimalBalancedRemovals(text: string | null): string[] | null {
  if (text === null || text.length > MAX_ENUMERATED_STRING) return null;
  let level = new Set([text]);
  while (level.size > 0) {
    const balanced = [...level].filter(isBalancedParens);
    if (balanced.length > 0) return balanced.sort();
    const next = new Set<string>();
    for (const candidate of level) {
      for (let index = 0; index < candidate.length; index += 1) {
        const ch = candidate[index];
        if (ch === '(' || ch === ')')
          next.add(candidate.slice(0, index) + candidate.slice(index + 1));
      }
      if (next.size > MAX_ENUMERATED_REMOVAL_STATES) return null;
    }
    level = next;
  }
  return null;
}

/** Every substring of maximal length that occurs at least twice (overlaps allowed). */
export function longestRepeatedSubstrings(text: string | null): string[] | null {
  if (text === null || text.length > MAX_ENUMERATED_STRING) return null;
  for (let length = text.length - 1; length >= 1; length -= 1) {
    const seen = new Map<string, number>();
    for (let start = 0; start + length <= text.length; start += 1) {
      const slice = text.slice(start, start + length);
      seen.set(slice, (seen.get(slice) ?? 0) + 1);
    }
    const repeated = [...seen.entries()].filter(([, count]) => count > 1).map(([slice]) => slice);
    if (repeated.length > 0) return repeated;
  }
  // No substring repeats, so the empty string is the only correct answer.
  return [''];
}

export function topologicalConstraints(
  input: RunnerJsonValue,
): { nodeCount: number; edges: Array<[number, number]> } | null {
  const adjacency = readArray(input, 'adj');
  if (adjacency.length === 0) return null;
  const edges: Array<[number, number]> = [];
  const seen = new Set<string>();
  for (const [before, rawNeighbors] of adjacency.entries()) {
    if (!Array.isArray(rawNeighbors)) return null;
    for (const rawAfter of rawNeighbors) {
      // `Number.isSafeInteger` is not a type predicate, so it leaves `rawAfter`
      // as the whole `RunnerJsonValue` union and the two range comparisons were
      // being made against a value TypeScript still believed could be an object.
      // The typeof guard is redundant at runtime — isSafeInteger already rejects
      // everything that is not a number — and is what carries the narrowing.
      if (
        typeof rawAfter !== 'number' ||
        !Number.isSafeInteger(rawAfter) ||
        rawAfter < 0 ||
        rawAfter >= adjacency.length
      ) {
        return null;
      }
      const after = Number(rawAfter);
      const key = `${before}:${after}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([before, after]);
    }
  }
  return { nodeCount: adjacency.length, edges };
}
