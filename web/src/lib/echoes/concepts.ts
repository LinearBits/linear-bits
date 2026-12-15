/**
 * Curated concept library — the "named pattern" half of the hybrid matcher.
 *
 * Each concept recognises a recognisable micro-pattern (a swap, a binary-search
 * midpoint, a visited-mark…) across the languages the corpus ships (Go / Python
 * / JS-TS / Java / C-family), so the Echoes panel can say "this is the swap
 * pattern" rather than just "blocks that look alike". Blocks that match no
 * concept still cluster structurally via the shape hash.
 *
 * Add a concept here and every block matching it groups automatically. Keep the
 * patterns conservative — a false positive mislabels a block for the learner.
 * Pure and framework-free.
 */
import type { ConceptDef } from './types';

interface ConceptMatcher extends ConceptDef {
  /** Any pattern matching flags the block. */
  patterns: RegExp[];
  /** Optional extra predicate for multi-signal patterns. */
  extra?: (text: string) => boolean;
}

/** Both signals must be present somewhere in the block. */
const both = (a: RegExp, b: RegExp) => (t: string) => a.test(t) && b.test(t);

/**
 * Sliding-window idioms across the corpus:
 * - fixed-k: `sum += a[right] - a[right-k]`
 * - expand + shrink: `for right` plus `left++` / `left = …`
 * - freq/need table: both ends touch a count map
 * - classic add-right / drop-left running sum
 */
function isWindowSlide(t: string): boolean {
  const fixedK = /\+=\s*\w+\[[^\]]+\]\s*-\s*\w+\[[^\]]*-\s*k\b/.test(t);
  const expandRight =
    /\bfor\s+(right|r|hi|end)\b\s*:?=/.test(t) || /\bwhile\s+[^\n{]*\b(right|r|hi|end)\b/.test(t);
  const shrinkLeft =
    /\b(left|lo|l|start)\b\s*(\+\+|\+=\s*1)/.test(t) ||
    /\b(left|lo|l|start)\b\s*=\s*[^\n]+/.test(t);
  const freqBothEnds = both(
    /\b(freq|need|have|count|cnt|seen|window)\b\s*\[[^\]]*(r|right|hi|end)/i,
    /\b(freq|need|have|count|cnt|seen|window)\b\s*\[[^\]]*(l|left|lo|start)/i,
  )(t);
  const addDrop = both(
    /\+=\s*\w+\[\s*(r|hi|right|end|j|i)\b/,
    /-=\s*\w+\[\s*(l|lo|left|start|i)\b/,
  )(t);
  return fixedK || (expandRight && shrinkLeft) || freqBothEnds || addDrop;
}

const MATCHERS: ConceptMatcher[] = [
  {
    id: 'swap',
    label: 'Swap two elements',
    blurb:
      'Exchange two array slots in place — the atomic move behind sorting, partitioning, and reversal.',
    simKey: 'swap',
    patterns: [
      // Tuple swap: a[i], a[j] = a[j], a[i]
      /\w+\[[^\]]+\]\s*,\s*\w+\[[^\]]+\]\s*=\s*\w+\[[^\]]+\]\s*,\s*\w+\[[^\]]+\]/,
      // Explicit swap helper
      /\bswap\s*\(/,
    ],
    // Temp-variable swap: tmp = a[i]; a[i] = a[j]; a[j] = tmp
    extra: (t) =>
      /(\b\w+)\s*:?=\s*(\w+)\[[^\]]+\][\s\S]{0,80}?\2\[[^\]]+\]\s*=\s*\2\[[^\]]+\][\s\S]{0,80}?\2\[[^\]]+\]\s*=\s*\1\b/.test(
        t,
      ),
  },
  {
    id: 'binary-search-mid',
    label: 'Binary-search midpoint',
    blurb: 'Halve the search space: pick the middle index, then discard one side.',
    simKey: 'binary-search',
    patterns: [
      /\b(mid|middle|m)\b\s*:?=[^\n]*(\/\s*2\b|>>\s*1\b)/,
      /\b(mid|middle|m)\b\s*:?=\s*\w+\s*\+\s*\(?\s*\(?\s*\w+\s*-\s*\w+\s*\)?/,
    ],
  },
  {
    id: 'two-pointer-move',
    label: 'Two pointers converging',
    blurb:
      'Walk two indices toward each other, touching each element once — O(n) instead of O(n²).',
    simKey: 'two-pointer',
    patterns: [],
    // Require a convergence header (`for lo < hi`) so a plain nested `i++ … j--`
    // loop (e.g. insertion sort) isn't mistaken for two pointers.
    extra: (t) =>
      /\b(for|while)\b[^\n{:]*\b(l|lo|left|start|i)\b\s*<=?\s*\b(r|hi|right|end|j)\b/.test(t) &&
      /\b(l|lo|left|start)\b\s*(\+\+|\+=\s*1)|\bi\+\+/.test(t) &&
      /\b(r|hi|right|end)\b\s*(--|-=\s*1)|\bj--/.test(t),
  },
  {
    id: 'window-slide',
    label: 'Sliding window update',
    blurb:
      'Add the entering element and drop the leaving one — reuse the running summary as the window moves.',
    simKey: 'window',
    patterns: [],
    extra: isWindowSlide,
  },
  {
    id: 'visited-mark',
    label: 'Mark as visited',
    blurb: 'Record a node the first time you reach it so the traversal never processes it twice.',
    simKey: 'visited',
    patterns: [
      /\b(visited|seen|vis|used|mark|marked|done)\b\s*\[[^\]]*\]\s*=\s*(true|1|True)\b/i,
      /\b(visited|seen|vis|used|marked)\b\s*\.\s*(add|insert|put)\s*\(/i,
    ],
  },
  {
    id: 'enqueue',
    label: 'Push onto the frontier',
    blurb: 'Add the next node to the queue / stack / heap that drives the traversal.',
    simKey: 'queue',
    patterns: [
      /\b(q|queue|stack|st|frontier|nextq|heap|pq)\b\s*=\s*append\s*\(/i,
      /\b(q|queue|stack|st|frontier|heap|pq)\b\s*\.\s*(push|append|offer|add|addLast|push_back)\s*\(/i,
      /\bheappush\s*\(/,
    ],
  },
  {
    id: 'dequeue',
    label: 'Pop the frontier',
    blurb: 'Take the next node off the queue / stack — BFS pulls the front, DFS the top.',
    simKey: 'queue',
    patterns: [
      /\.\s*(popleft|pop|poll|remove|removeFirst|removeLast|dequeue|shift)\s*\(/i,
      /\bheappop\s*\(/,
      /\b(q|queue|stack|frontier)\b\s*=\s*\1\s*\[\s*1\s*:\s*\]/i,
    ],
  },
  {
    id: 'neighbor-relax',
    label: 'Relax a neighbor',
    blurb:
      'Improve a neighbor’s recorded distance/level from the current node — the heart of BFS & Dijkstra.',
    simKey: 'relax',
    patterns: [/\b(dist|d|dep|depth|level|lvl|cost)\b\s*\[[^\]]+\]\s*=\s*\w+\s*\[[^\]]+\]\s*\+/i],
  },
  {
    id: 'hashmap-count',
    label: 'Frequency count',
    blurb:
      'Tally occurrences in a hash map — the workhorse of anagrams, dedupe, and “most common”.',
    simKey: 'counter',
    patterns: [
      /\b(count|cnt|freq|counter|counts|tally|hist|m|mp|map)\b\s*\[[^\]]+\]\s*(\+\+|\+=\s*1)/i,
      /\.\s*get\s*\([^,]+,\s*0\s*\)\s*\+\s*1/,
      /\bCounter\s*\(/,
    ],
  },
  {
    id: 'prefix-sum',
    label: 'Prefix accumulate',
    blurb: 'Carry a running total so any range sum is a single subtraction later.',
    simKey: 'prefix',
    patterns: [
      /\b(\w+)\s*\[[^\]]+\]\s*=\s*\1\s*\[[^\]]*-\s*1[^\]]*\]\s*\+/,
      /\b(sum|total|acc|running|prefix|pre|run)\b\s*\+=\s*/i,
    ],
  },
  {
    id: 'guard-empty',
    label: 'Guard the empty input',
    blurb: 'Handle the empty / null case up front and bail before the main work.',
    simKey: 'guard',
    patterns: [
      /\bif\b[^\n{]*(len\s*\(\s*\w+\s*\)\s*==\s*0|==\s*(nil|null|None)|\bnot\s+\w+\b|\.\s*(isEmpty|empty)\s*\(\s*\))[\s\S]{0,60}?\b(return|continue|break)\b/,
    ],
  },
  {
    id: 'binary-search-bound',
    label: 'Narrow the search bound',
    blurb: 'Discard half the range: move a bound just past the midpoint toward the answer.',
    simKey: 'binary-search',
    patterns: [/\b(lo|left|l|hi|right|h|r)\b\s*=\s*\bmid\b\s*[+-]\s*1\b/],
  },
  {
    id: 'running-best',
    label: 'Track the running best',
    blurb: 'Keep the max/min seen so far, updating it as you scan.',
    simKey: 'scan',
    patterns: [/[:=]=?\s*(max|min|Math\.max|Math\.min)\s*\(/],
  },
  {
    id: 'sort-call',
    label: 'Sort first',
    blurb: 'Impose order so later steps — two pointers, greedy, binary search — can assume it.',
    simKey: 'sort',
    patterns: [
      /\bsort\.\s*\w+\s*\(/,
      /\b(Arrays|Collections)\.\s*sort\s*\(/,
      /\.\s*sort\s*\(\s*\)/,
      /\bsorted\s*\(/,
    ],
  },
  {
    id: 'dp-transition',
    label: 'DP transition',
    blurb: 'Fill a table cell from already-solved smaller subproblems.',
    simKey: 'grid',
    patterns: [
      /\b(dp|memo|cache|tab|table|opt)\b\s*(\[[^\]]*\])+\s*=\s*[^\n]*\b(dp|memo|cache|tab|table|opt)\b\s*\[/i,
    ],
  },
  {
    id: 'fast-slow-pointer',
    label: 'Fast & slow pointers',
    blurb: 'Advance one pointer twice as fast — they meet iff there is a cycle (Floyd).',
    simKey: 'two-pointer',
    patterns: [/\bfast\b[^\n]*\.\s*(next|Next)\b[^\n]*\.\s*(next|Next)\b/i, /\.next\.next\b/i],
  },
  {
    id: 'node-struct',
    label: 'Node definition',
    blurb: 'The linked-list / tree node the whole problem is built on.',
    simKey: 'scan',
    patterns: [/\b(type|class|struct)\s+\w*Node\b/],
  },
  {
    id: 'grid-dims',
    label: 'Grid dimensions',
    blurb: 'Read rows × cols up front so every index stays in bounds.',
    simKey: 'grid',
    patterns: [/\b\w+\s*,\s*\w+\s*[:=]?=\s*len\s*\([^)]+\)\s*,\s*len\s*\([^)]+\[\s*0\s*\]\s*\)/],
  },
  {
    id: 'union-find',
    label: 'Union-Find path compression',
    blurb: 'Point each node straight at its root so future finds are near-constant.',
    simKey: 'scan',
    patterns: [
      /\b(parent|par|root|uf|ds)\b\s*\[[^\]]+\]\s*=\s*(find|Find)\s*\(/,
      /\breturn\s+(find|Find)\s*\(\s*(parent|par|root)\b/,
    ],
  },
  {
    id: 'dummy-node',
    label: 'Dummy head node',
    blurb: 'A throwaway head that removes the “empty list” special case from list surgery.',
    simKey: 'scan',
    patterns: [/\bdummy\w*\b\s*[:=]/i],
  },
  {
    id: 'memo-hit',
    label: 'Memo hit',
    blurb:
      'Return a cached answer when this subproblem was already solved — the early exit that makes DP fast.',
    simKey: 'scan',
    patterns: [
      /\bif\s+\w+,?\s*ok\s*:=\s*(memo|cache|dp)\b/i,
      /\bif\s+\([^)]*\b(memo|cache)\b[^\)]*\.(containsKey|contains)\s*\(/i,
      /\bif\s+\w+\s+in\s+(memo|cache)\b/i,
      /\bif\s+\([^)]*\b(memo|cache)\s*\[[^\]]+\]\s*(!==?\s*undefined|!=\s*null)/i,
    ],
  },
  {
    id: 'grid-dirs',
    label: 'Four-direction deltas',
    blurb: 'The compass of a grid walk — up, down, left, right — so neighbors are just offsets.',
    simKey: 'grid',
    patterns: [
      /\bdirs?\b\s*[:=]\s*\[/i,
      /\{\s*\{\s*0\s*,\s*1\s*\}\s*,\s*\{\s*0\s*,\s*-?\s*1\s*\}\s*,\s*\{\s*1\s*,\s*0\s*\}\s*,\s*\{\s*-?\s*1\s*,\s*0\s*\}\s*\}/,
      /\[\s*\[\s*0\s*,\s*1\s*\]\s*,\s*\[\s*0\s*,\s*-?\s*1\s*\]\s*,\s*\[\s*1\s*,\s*0\s*\]\s*,\s*\[\s*-?\s*1\s*,\s*0\s*\]\s*\]/,
    ],
  },
  {
    id: 'in-bounds',
    label: 'In-bounds guard',
    blurb: 'Reject a neighbor before you touch it — stay inside the grid’s rows and columns.',
    simKey: 'grid',
    patterns: [
      /\b(\w+)\s*<\s*0\s*\|\|\s*\1\s*>=\s*\w+\s*\|\|\s*(\w+)\s*<\s*0\s*\|\|\s*\2\s*>=/,
      /\b(\w+)\s*<\s*0\s*or\s+\1\s*>=\s*\w+\s*or\s+(\w+)\s*<\s*0\s*or\s+\2\s*>=/i,
    ],
  },
  {
    id: 'binary-search-init',
    label: 'Binary-search bounds',
    blurb: 'Pin the search to the whole array: lo at the start, hi at the last index.',
    simKey: 'binary-search',
    patterns: [/\b(lo|low|left|l)\b\s*,\s*\b(hi|high|right|r)\b\s*:?=\s*0\s*,\s*len\s*\(/],
  },
  {
    id: 'list-advance',
    label: 'Advance the list pointer',
    blurb: 'Step one node forward — the basic walk of every linked-list scan.',
    simKey: 'scan',
    patterns: [/\b(cur|curr|node|p|slow|fast|head)\b\s*=\s*\1\.(Next|next)\b/],
  },
  {
    id: 'reverse-links',
    label: 'Rewire the next pointer',
    blurb: 'Point the current node backward — the atomic move that reverses a list in place.',
    simKey: 'swap',
    patterns: [/\.(Next|next)\s*=\s*prev\b/],
  },
  {
    id: 'path-snapshot',
    label: 'Snapshot the path',
    blurb:
      'Copy the current path into the answer so later backtracking cannot mutate what you saved.',
    simKey: 'scan',
    patterns: [
      /\bcopy\s*\(\s*\w+\s*,\s*path\s*\)/,
      /append\s*\(\s*\[\]\w+\s*\{\s*\}\s*,\s*path\b/,
      /\blist\s*\(\s*path\s*\)/,
      /\[\s*\.\.\.path\s*\]/,
      /new\s+ArrayList\s*[<(][^)]*path/i,
    ],
  },
  {
    id: 'backtrack-undo',
    label: 'Undo after recurse',
    blurb:
      'Restore the board or swap back after the recursive call — explore every branch without leaking state.',
    simKey: 'scan',
    patterns: [
      /\/\/\s*backtrack\b/i,
      /\bqueens\s*\[[^\]]+\]\s*=\s*-1\b/,
      /\b(used|visited|chosen)\s*\[[^\]]+\]\s*=\s*(false|False|0)\b/,
      /\bboard\s*\[[^\]]+\]\s*\[[^\]]+\]\s*=\s*(ch|#|\w+)\b/,
    ],
    extra: (t) =>
      // Swap-back immediately after a recursive call (permutations style).
      /\w+\[[^\]]+\]\s*,\s*\w+\[[^\]]+\]\s*=\s*\w+\[[^\]]+\]\s*,\s*\w+\[[^\]]+\][\s\S]{0,120}?\b(bt|dfs|perm|place|backtrack)\w*\s*\(/.test(
        t,
      ) &&
      /\b(bt|dfs|perm|place|backtrack)\w*\s*\([\s\S]{0,120}?\w+\[[^\]]+\]\s*,\s*\w+\[[^\]]+\]\s*=\s*\w+\[[^\]]+\]\s*,\s*\w+\[[^\]]+\]/.test(
        t,
      ),
  },
  {
    id: 'mono-stack',
    label: 'Monotonic stack shrink',
    blurb: 'Pop while the top breaks the order you need — keep the stack increasing or decreasing.',
    simKey: 'queue',
    patterns: [
      /\bfor\s+len\s*\(\s*(stack|st|dq|deque)\s*\)\s*>\s*0\s*&&/,
      /\bwhile\s+(stack|st|dq|deque)\s+and\b/i,
      /\bwhile\s+(!?\s*(stack|st|dq|deque)\.(isEmpty|empty)\s*\(\s*\)|\s*len\s*\(\s*(stack|st)\s*\)\s*>)/i,
    ],
  },
  {
    id: 'carry-digit',
    label: 'Digit carry',
    blurb: 'Keep the ones digit and pass the tens forward — how you add numbers digit by digit.',
    simKey: 'scan',
    patterns: [],
    extra: (t) =>
      /\bcarry\b/.test(t) &&
      (/\bcarry\b\s*[:=]/.test(t) || /\/\s*10\b/.test(t) || /%\s*10\b/.test(t)),
  },
  {
    id: 'xor-fold',
    label: 'XOR accumulate',
    blurb: 'Fold values with XOR — duplicates cancel, and the survivor is the odd one out.',
    simKey: 'scan',
    patterns: [/\w+\s*\^=\s*/],
  },
  {
    id: 'trie-descend',
    label: 'Trie child step',
    blurb: 'Follow the edge for the next character — one step deeper in the prefix tree.',
    simKey: 'scan',
    patterns: [
      /\bchildren\s*\[\s*\w+\s*-\s*'a'\s*\]/,
      /\bchildren\s*\[\s*idx\s*\]/,
      /\.\s*children\s*\[\s*\w+\s*\]/,
    ],
  },
  {
    id: 'flood-mark',
    label: 'Mark the cell in place',
    blurb:
      'Overwrite a grid cell so you never re-enter it — flood fill without a separate visited set.',
    simKey: 'visited',
    patterns: [
      /\b(grid|board)\s*\[[^\]]+\]\s*\[[^\]]+\]\s*=\s*'[0#]'/,
      /\b(grid|board)\s*\[[^\]]+\]\s*\[[^\]]+\]\s*=\s*0\b/,
    ],
  },
];

/** The concept metadata (no matchers) for the runtime index / panel. */
export const CONCEPTS: ConceptDef[] = MATCHERS.map(({ id, label, blurb, simKey }) => ({
  id,
  label,
  blurb,
  ...(simKey ? { simKey } : {}),
}));

/** Ids of every concept a block matches (order = MATCHERS declaration order). */
export function matchConcepts(text: string): string[] {
  const out: string[] = [];
  for (const m of MATCHERS) {
    const hit = m.patterns.some((p) => p.test(text)) || (m.extra?.(text) ?? false);
    if (hit) out.push(m.id);
  }
  return out;
}
