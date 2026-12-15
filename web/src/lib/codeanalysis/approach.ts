/**
 * Approach classification — "what kind of solution is this?" — from the same
 * structural read the complexity estimate uses.
 *
 * The label is a *description of what the code contains*, never a judgement:
 * `brute-force` is only claimed when nested input-sized loops carry the work and
 * no auxiliary structure is in play, because that is the one case where the
 * phrase is falsifiable from the source alone.
 */
import {
  looksLikeBinarySearch,
  HEAP_USE_RE,
  MEMO_RE,
  SORT_CALL_RE,
  STACK_RE,
  TRAVERSAL_RE,
  TWO_POINTER_HINT_RE,
} from './tokens';
import type { CodeStructure } from './structure';

export type ApproachKind =
  | 'brute-force'
  | 'hash-lookup'
  | 'two-pointer'
  | 'binary-search'
  | 'sorting'
  | 'heap'
  | 'stack'
  | 'traversal'
  | 'memoized'
  | 'single-pass'
  | 'unclassified';

export interface ApproachSummary {
  kind: ApproachKind;
  label: string;
  /** Structures actually declared in the source, for the "what you used" chip row. */
  structures: string[];
}

const APPROACH_LABELS: Record<ApproachKind, string> = {
  'brute-force': 'Nested brute-force scan',
  'hash-lookup': 'Hash lookup',
  'two-pointer': 'Two pointers',
  'binary-search': 'Binary search',
  sorting: 'Sort first',
  heap: 'Heap / priority queue',
  stack: 'Stack',
  traversal: 'Graph or tree traversal',
  memoized: 'Memoised recursion',
  'single-pass': 'Single pass',
  unclassified: 'Not classified',
};

const STRUCTURE_LABELS: Record<string, string> = {
  map: 'hash map',
  set: 'hash set',
  list: 'array / list',
  heap: 'heap',
  deque: 'deque',
};

function maxLinearNesting(structure: CodeStructure): number {
  let deepest = 0;
  for (const loop of structure.loops) {
    if (loop.growth !== 'linear') continue;
    const nesting = structure.loops.filter(
      (outer) => outer.growth === 'linear' && outer.line <= loop.line && loop.line <= outer.endLine,
    ).length;
    deepest = Math.max(deepest, nesting);
  }
  return deepest;
}

export function classifyApproach(structure: CodeStructure): ApproachSummary {
  const text = structure.source.lines.map((line) => line.text).join('\n');
  const kinds = new Set(structure.structures.values());
  const structures = [...kinds].map((kind) => STRUCTURE_LABELS[kind] ?? kind).sort();
  const nesting = maxLinearNesting(structure);

  const kind: ApproachKind = (() => {
    if (structure.recursiveFunctions.size > 0 && MEMO_RE.test(text)) return 'memoized';
    if (kinds.has('heap') || HEAP_USE_RE.test(text)) return 'heap';
    if (looksLikeBinarySearch(text)) return 'binary-search';
    if (TRAVERSAL_RE.test(text) || kinds.has('deque')) return 'traversal';
    if (nesting >= 2 && kinds.size === 0) return 'brute-force';
    if (kinds.has('map') || kinds.has('set')) return 'hash-lookup';
    if (SORT_CALL_RE.test(text)) return 'sorting';
    if (STACK_RE.test(text)) return 'stack';
    if (TWO_POINTER_HINT_RE.test(text) && nesting <= 1) return 'two-pointer';
    if (nesting >= 2) return 'brute-force';
    if (nesting === 1) return 'single-pass';
    return 'unclassified';
  })();

  return { kind, label: APPROACH_LABELS[kind], structures };
}
