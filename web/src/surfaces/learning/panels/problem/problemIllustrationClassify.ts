import { gridFrom, sequenceFrom } from './problemIllustrationParse';
import type {
  ArrayIllustrationVisual,
  ProblemIllustrationKind,
  ProblemIllustrationModel,
  ProblemIllustrationSource,
} from './problemIllustrationTypes';

function includesAny(haystack: string, values: readonly string[]): boolean {
  return values.some((value) => haystack.includes(value));
}

export function inferKind(source: ProblemIllustrationSource): ProblemIllustrationKind {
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

export function inferArrayVisual(source: ProblemIllustrationSource): ArrayIllustrationVisual {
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

export function kindLabel(kind: ProblemIllustrationKind): string {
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

export function arrayVisualLabel(visual: ArrayIllustrationVisual): string | undefined {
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

export function hintsFor(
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

export function inferStringVisual(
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
