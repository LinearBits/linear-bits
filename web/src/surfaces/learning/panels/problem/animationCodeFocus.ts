/**
 * Which source line the replay's code panel highlights for the current step.
 *
 * A recorded frame carries a `move.type` (INIT / MID / SWAP …) but no line
 * number, and every problem ships two to four language ports of the same
 * algorithm — so a line index authored against the Go reference would point at
 * the wrong statement in the Java or Python port. The mapping is therefore
 * authored as ordered *patterns* matched against whichever source is on screen:
 * the first line that matches wins, which keeps one entry correct across ports.
 *
 * Animations with no entry here render their code with no active line. That is
 * deliberate — a guessed highlight teaches the wrong line, and the board plus
 * the step narration already carry the step. For the same reason a move whose
 * statement is genuinely ambiguous in the source (the same swap reached from two
 * different helpers, say) is left out rather than pinned to one of them.
 */

import { hasOwn } from '@/lib/runtime/hasOwn';
import { fnv1a32 } from '@/lib/utils/fnv1a';
import { memoizePure } from '@/lib/utils/pureMemo';
import {
  accountQuery,
  fetchAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';

export type AutoFocusMap = Readonly<Record<string, MoveFocusPatterns>>;
type AutoFocusShard = { FOCUS_BY_ANIMATION_AUTO_SHARD: AutoFocusMap };

/**
 * The batch-authored table, one lazy chunk per hash shard: the replay dialog
 * needs one animation's patterns, not ~200 KB covering every problem. An id
 * lives in shard `fnv1a32(id) % AUTO_FOCUS_SHARDS.length`.
 */
const AUTO_FOCUS_SHARDS: readonly (() => Promise<AutoFocusShard>)[] = [
  () => import('./animationCodeFocusAuto/shard00.generated'),
  () => import('./animationCodeFocusAuto/shard01.generated'),
  () => import('./animationCodeFocusAuto/shard02.generated'),
  () => import('./animationCodeFocusAuto/shard03.generated'),
  () => import('./animationCodeFocusAuto/shard04.generated'),
  () => import('./animationCodeFocusAuto/shard05.generated'),
  () => import('./animationCodeFocusAuto/shard06.generated'),
  () => import('./animationCodeFocusAuto/shard07.generated'),
  () => import('./animationCodeFocusAuto/shard08.generated'),
  () => import('./animationCodeFocusAuto/shard09.generated'),
  () => import('./animationCodeFocusAuto/shard10.generated'),
  () => import('./animationCodeFocusAuto/shard11.generated'),
  () => import('./animationCodeFocusAuto/shard12.generated'),
  () => import('./animationCodeFocusAuto/shard13.generated'),
  () => import('./animationCodeFocusAuto/shard14.generated'),
  () => import('./animationCodeFocusAuto/shard15.generated'),
];

/** Which shard file holds an animation's auto patterns. */
export function animationAutoFocusShard(animationId: string): number {
  return fnv1a32(animationId) % AUTO_FOCUS_SHARDS.length;
}

/** One shard of the auto table, loaded once per session; a failed chunk retries on the next read. */
export function animationAutoFocusShardQuery(index: number): AccountQuery<AutoFocusMap> {
  return accountQuery(
    ['learning', 'animation-auto-focus', index],
    async () => {
      const loader = AUTO_FOCUS_SHARDS[index];
      return loader ? (await loader()).FOCUS_BY_ANIMATION_AUTO_SHARD : {};
    },
    { staleTime: Infinity },
  );
}

/** The shard that can hold this animation's auto patterns. */
export function animationAutoFocusQuery(animationId: string): AccountQuery<AutoFocusMap> {
  return animationAutoFocusShardQuery(animationAutoFocusShard(animationId));
}

/** Load the one shard that can hold this animation's auto patterns. */
export function ensureAnimationAutoFocusFor(animationId: string): Promise<AutoFocusMap> {
  return fetchAccountQuery(animationAutoFocusQuery(animationId));
}

/** Load every shard — for the contract tests that walk the whole table. */
export async function ensureAnimationAutoFocus(): Promise<AutoFocusMap> {
  const shards = await Promise.all(
    AUTO_FOCUS_SHARDS.map((_, index) => fetchAccountQuery(animationAutoFocusShardQuery(index))),
  );
  return Object.assign({}, ...shards) as AutoFocusMap;
}

const NO_AUTO_FOCUS: AutoFocusMap = {};

/**
 * A line matcher: a regex source, or `[anchor, line]` for "the first line
 * matching `line` at or after the first line matching `anchor`". The pair form
 * is what separates a trie's insert walk from its identical-looking search walk.
 */
type FocusPattern = string | readonly [anchor: string, line: string];

/**
 * One candidate for a move. The `when` form is skipped unless the step's caption
 * matches — a heap's SWAP is reached from both sift-up and sift-down, and only
 * the sentence the step narrates says which.
 */
type FocusRule = FocusPattern | { readonly when: string; readonly then: readonly FocusPattern[] };

/** Move type → ordered rules; the first line matching any of them wins. */
export type MoveFocusPatterns = Readonly<Record<string, readonly FocusRule[]>>;

/** The step being resolved: its type, and the sentence it narrates. */
export interface FocusMove {
  readonly type: string;
  readonly caption?: string | undefined;
}

/** Assignment to `name`, in Go (`:=`), Java/Python (`=`), but never `==`/`<=`. */
function assign(name: string): string {
  return `\\b${name}\\b\\s*(?::=|[-+]?=(?!=))`;
}

/**
 * The loop that drives a variable — `for i :=`, `for (int i = `, `for i in`, and
 * the `while width < n` shape Python uses where Go and Java use a counted `for`.
 */
function loopOver(name: string): string {
  return `(?:for|while)\\s*\\(?\\s*(?:int\\s+|let\\s+|var\\s+)?${name}\\b|for ${name} in `;
}

const BINARY_SEARCH: MoveFocusPatterns = {
  INIT: [
    `${assign('lo')}\\s*0`,
    '\\blo\\s*,\\s*hi\\b\\s*(?::=|=)',
    `${assign('low')}\\s*0`,
    `${assign('left')}\\s*0`,
  ],
  MID: [assign('mid')],
  FOUND: ['return\\s+mid'],
  RIGHT: [`${assign('lo')}\\s*mid`, `${assign('low')}\\s*mid`, `${assign('left')}\\s*mid`],
  LEFT: [`${assign('hi')}\\s*mid`, `${assign('high')}\\s*mid`, `${assign('right')}\\s*mid`],
  MISS: ['return\\s+(?:-1|nil|null|None)'],
};

/** Go names the recursive helper `rec`, Java overloads `search`, Python nests `visit`. */
const RECURSE = '(?:rec|visit|search|helper|go)';

const BINARY_SEARCH_RECURSIVE: MoveFocusPatterns = {
  INIT: [`${RECURSE}\\(\\s*(?:nums\\s*,\\s*target\\s*,\\s*)?0\\b`],
  CALL: [assign('mid')],
  FOUND: ['return\\s+mid'],
  RIGHT: [`${RECURSE}\\([^)]*mid\\s*\\+\\s*1`],
  LEFT: [`${RECURSE}\\([^)]*mid\\s*-\\s*1`],
  MISS: ['return\\s+(?:-1|nil|null|None)'],
};

const TWO_SUM_SORTED: MoveFocusPatterns = {
  INIT: [
    '\\b(?:lo|low|left)\\s*,\\s*(?:hi|high|right)\\b\\s*(?::=|=)',
    `${assign('low')}\\s*0`,
    `${assign('lo')}\\s*0`,
  ],
  FOUND: ['return\\b.*\\b(?:lo|low|left)\\s*\\+\\s*1'],
  LOW: ['\\b(?:lo|low|left)\\+\\+', '\\b(?:lo|low|left)\\s*\\+=\\s*1'],
  HIGH: ['\\b(?:hi|high|right)--', '\\b(?:hi|high|right)\\s*-=\\s*1'],
  MISS: ['return\\s+(?:nil|null|None)\\b'],
};

const BUBBLE_SORT: MoveFocusPatterns = {
  INIT: [`${assign('n')}\\s*len\\(`, loopOver('i')],
  CMP: ['if[\\s(]+.*\\[j\\]\\s*>'],
  SWAP: ['\\[j\\]\\s*,\\s*\\w+\\[j\\s*\\+\\s*1\\]\\s*=', `${assign('value')}\\s*\\w+\\[j\\]`],
  // The pass boundary: the early-exit check that decides whether another sweep
  // is needed — and, when it fires, the line the sort finishes on.
  LOCK: ['!\\s*swapped', 'not swapped', loopOver('i')],
  // An early stop leaves through the break (Java returns on the check itself);
  // a run that used every pass ends when the pass loop does.
  DONE: [{ when: 'stop early', then: ['^\\s*break\\b', '!\\s*swapped'] }, loopOver('i')],
};

const SELECTION_SORT: MoveFocusPatterns = {
  INIT: [loopOver('i')],
  MIN: [
    // A smaller value found mid-scan moves the minimum; the round's start assumes it.
    { when: 'is smaller', then: ['\\b(?:minIdx|minIndex|min_idx)\\s*=\\s*j\\b'] },
    '\\b(?:minIdx|minIndex|min_idx)\\b\\s*(?::=|=)\\s*i\\b',
  ],
  SCAN: ['if[\\s(]+.*\\[j\\]\\s*<'],
  SWAP: [
    { when: 'already at index', then: ['if[\\s(]+.*\\b(?:minIdx|minIndex|min_idx)\\s*!=\\s*i\\b'] },
    '\\[i\\]\\s*,\\s*\\w+\\[min\\w*\\]\\s*=',
    `${assign('value')}\\s*\\w+\\[i\\]`,
    '\\[i\\]\\s*,\\s*\\w+\\[m\\]\\s*=',
  ],
  LOCK: [loopOver('i')],
  DONE: [loopOver('i')],
};

const INSERTION_SORT: MoveFocusPatterns = {
  INIT: [loopOver('i')],
  KEY: [assign('key')],
  CMP: ['(?:while|for)[\\s(]+.*\\bj\\b\\s*>=\\s*0'],
  SHIFT: ['\\[j\\s*\\+\\s*1\\]\\s*=\\s*\\w+\\[j\\]'],
  PLACE: ['\\[j\\s*\\+\\s*1\\]\\s*=\\s*key'],
  DONE: [loopOver('i')],
};

const MERGE_SORT: MoveFocusPatterns = {
  INIT: [loopOver('width')],
  MERGE: [loopOver('lo')],
  CMP: ['\\[i\\]\\s*<=\\s*\\w+\\[j\\]'],
  // The caption names which run the value came from; Java takes both runs on
  // one ternary line, so it falls through to the first write.
  WRITE: [
    {
      when: 'Right run is exhausted',
      then: [`${loopOver('i')}\\s*<=?\\s*mid\\s*\\)?\\s*(?:\\{|:|buf)`],
    },
    {
      when: 'Left run is exhausted',
      then: [`${loopOver('j')}\\s*<=?\\s*hi\\s*\\)?\\s*(?:\\{|:|buf)`],
    },
    { when: 'from the right run', then: ['\\b(?:buf|buffer|tmp|temp)\\[k\\]\\s*=\\s*\\w+\\[j\\]'] },
    '\\b(?:buf|buffer|tmp|temp)\\[k(?:\\+\\+)?\\]\\s*=',
  ],
  // The width loop is what terminates when the array is one sorted run.
  DONE: [loopOver('width')],
};

/** Go drives the ranges from a stack; Java and Python recurse from a driver call. */
const QUICK_SORT_DRIVER = [
  assign('stack'),
  'quick_?[Ss]ort\\(\\s*\\w+\\s*,\\s*0\\b',
  '\\bhi\\s*=\\s*len\\(',
];

const QUICK_SORT: MoveFocusPatterns = {
  INIT: QUICK_SORT_DRIVER,
  SEAT: [
    // Seating the pivot is the swap after the scan; Java spells it in three
    // lines, the first of which follows the scan's own swap.
    {
      when: 'Swap the pivot',
      then: [
        '\\[i\\]\\s*,\\s*\\w+\\[hi\\]\\s*=',
        ['\\bnums\\[j\\]\\s*=\\s*value', 'int\\s+value\\s*=\\s*\\w+\\[i\\]'],
      ],
    },
    'if[\\s(]+.*\\blo\\s*>=\\s*hi',
  ],
  PIVOT: [`${assign('pivot')}\\s*\\w+\\[hi\\]`],
  CMP: ['if[\\s(]+.*\\[j\\]\\s*<\\s*pivot'],
  SWAP: ['\\[i\\]\\s*,\\s*\\w+\\[j\\]\\s*=', `${assign('value')}\\s*\\w+\\[i\\]`],
  DONE: QUICK_SORT_DRIVER,
};

const HEAP_SORT: MoveFocusPatterns = {
  INIT: ['/\\s*2\\s*-\\s*1'],
  HEAPIFY: [
    { when: 'max-heap is built', then: [loopOver('end')] },
    'sift_?[Dd]own\\(\\s*\\w+\\s*,\\s*(?:i|root)\\b',
    '/\\s*2\\s*-\\s*1',
  ],
  SIFT: [
    { when: 'right child', then: ['if[\\s(]+.*\\bright\\s*<\\s*size'] },
    'if[\\s(]+.*\\bleft\\s*<\\s*size',
  ],
  SWAP: ['\\[root\\]\\s*,\\s*\\w+\\[largest\\]\\s*=', `${assign('value')}\\s*\\w+\\[root\\]`],
  EXTRACT: ['\\[0\\]\\s*,\\s*\\w+\\[end\\]\\s*=', `${assign('value')}\\s*\\w+\\[0\\]`],
  DONE: [loopOver('end')],
};

const LONGEST_SUBSTRING: MoveFocusPatterns = {
  INIT: [assign('seen'), '\\bseen\\b\\s*,'],
  EXPAND: [
    `${assign('c')}\\s*\\w+\\[right\\]`,
    'charAt\\(\\s*right\\s*\\)',
    '\\bfor\\b.*\\bright\\b',
  ],
  // The repeat is inside the window: left jumps past it.
  JUMP: [`${assign('left')}\\s*.*\\+\\s*1`],
  // The repeat is behind the window, so the guard falls through and left holds.
  STALE: ['>=\\s*left\\b'],
  BEST: [`${assign('best')}\\s*(?:right|max\\(|Math\\.max)`, assign('best')],
  DONE: ['return\\s+best'],
};

/** The running sum is `sum` in Go and `window` in the Java and Python ports. */
const WINDOW = '(?:sum|window)';

const MAX_SUBARRAY_SUM_K: MoveFocusPatterns = {
  INIT: [`\\b${WINDOW}\\b\\s*(?::=|=)\\s*(?:0|sum\\()`],
  // The step that closes the first window names it as the first best.
  BUILD: [`\\bbest\\b\\s*(?::=|=(?!=))\\s*${WINDOW}\\b`],
  SLIDE: [`\\b${WINDOW}\\s*\\+=\\s*\\w+\\[right\\]`],
  // `best := sum` is the seed, `best = sum` the update — only the latter is a
  // new best, so the `:=` form must not match first.
  BEST: ['\\bbest\\b\\s*=(?!=)\\s*(?:Math\\.max|max\\()', `\\bbest\\b\\s*=(?!=)\\s*${WINDOW}\\b`],
  DONE: ['return\\s+best'],
};

/** Go keeps a `curr` cursor; Java and Python advance `head` itself. */
const CURSOR = '(?:curr?|head)';
const PREV = '(?:prev|previous)';

const LINKED_LIST_CYCLE: MoveFocusPatterns = {
  INIT: ['\\bslow\\s*,\\s*fast\\b\\s*(?::=|=)', `${assign('slow')}\\s*(?:fast\\s*=\\s*)?head`],
  STEP: [`${assign('slow')}\\s*slow\\.`, `${assign('slow')}\\s*slow\\b`],
  MEET: ['return\\s+(?:true|True)\\b'],
  NOCYCLE: ['return\\s+(?:false|False)\\b'],
};

const REVERSE_LINKED_LIST: MoveFocusPatterns = {
  INIT: [
    `${assign('curr')}\\s*head`,
    `${assign('cur')}\\s*head`,
    `\\b${PREV}\\b\\s*(?::=|=)\\s*(?:nil|null|None)\\b`,
    `\\bvar\\s+${PREV}\\b`,
  ],
  SAVE: [`\\b(?:next|following)\\b\\s*(?::=|=)\\s*${CURSOR}\\.`],
  REWIRE: [`\\b${CURSOR}\\.\\w+\\s*=\\s*${PREV}\\b`],
  ADVANCE: [`\\b${PREV}\\b\\s*(?::=|=)\\s*${CURSOR}\\b`, `\\b${PREV}\\s*,\\s*head\\b`],
  DONE: [`return\\s+${PREV}\\b`],
};

const TREE_TRAVERSALS: MoveFocusPatterns = {
  INIT: [
    '\\bout\\b\\s*(?::=|=)\\s*(?:\\[|new |list\\()',
    '\\bout\\s*,\\s*queue\\b',
    assign('out'),
    assign('result'),
  ],
  VISIT: [
    'append\\(\\s*\\*?out',
    '\\bout\\.add\\(',
    '\\bout\\.append\\(',
    '\\bout\\.push\\(',
    '\\bresult\\.(?:add|append|push)\\(',
  ],
  DONE: ['return\\s+(?:out|result)\\b'],
};

const INTERVAL_SCHEDULING: MoveFocusPatterns = {
  INIT: ['\\bsort'],
  CONSIDER: ['if[\\s(]+.*>=\\s*last_?[Ee]nd'],
  REJECT: ['if[\\s(]+.*>=\\s*last_?[Ee]nd'],
  ACCEPT: ['chosen\\s*=\\s*append', '\\bchosen\\.(?:add|append|push)\\('],
  DONE: ['return\\s+chosen'],
};

/** Go calls the accumulating forest `mst`; the Java and Python ports call it `tree`. */
const FOREST = '(?:mst|tree)';

const UNION_FIND: MoveFocusPatterns = {
  // `import "sort"` is line 1 of the Go port, so the sort *call* is the anchor.
  INIT: ['sort\\.Slice|Arrays\\.sort|\\bsorted\\('],
  // Considering an edge is asking union() whether its ends are already joined.
  CONSIDER: ['if[\\s(]+.*\\bunion\\(', '\\bfor\\b.*\\bedges\\b'],
  ACCEPT: [`\\b${FOREST}\\s*=\\s*append`, `\\b${FOREST}\\.(?:add|append|push)\\(`],
  REJECT: ['if[\\s(]+.*\\bra\\s*==\\s*rb\\b', 'if[\\s(]+.*\\ba\\s*==\\s*b\\b'],
  DONE: [`return\\s+${FOREST}\\b`, `return\\s+new\\s+Object\\[\\]\\{\\s*${FOREST}`],
};

const N_QUEENS: MoveFocusPatterns = {
  INIT: ['\\bqueens\\b\\s*(?::=|=)\\s*(?:make|new|\\[)'],
  SOLVED: ['if[\\s(]+.*\\brow\\s*==\\s*(?:n\\b|queens\\.length|len\\()'],
  TRY: [loopOver('col(?:umn)?')],
  CONFLICT: ['abs\\('],
  PLACE: ['\\bqueens\\[row\\]\\s*=\\s*col(?:umn)?\\b'],
  BACKTRACK: ['\\bqueens\\[row\\]\\s*=\\s*-1'],
  // Row 0 ran out of columns: the placer itself gives up. Anchored past the
  // safety check, whose own `return false` comes first in every port.
  NO_SOLUTION: [['(?:place\\s*=\\s*func|def place|boolean place)', 'return\\s+(?:false|False)\\b']],
};

/** Go walks with `cur`; Java and Python walk with `node`. */
const TRIE_CURSOR = '(?:cur|node)';
const TRIE_INSERT = '(?:^|\\W)[Ii]nsert\\s*\\(';
const TRIE_SEARCH = '(?:^|\\W)[Ss]earch\\s*\\(';
const TRIE_DESCEND: readonly FocusPattern[] = [
  '\\bcur\\s*=\\s*next',
  'computeIfAbsent|setdefault',
  `\\b${TRIE_CURSOR}\\s*=\\s*${TRIE_CURSOR}\\.children`,
];

const TRIE: MoveFocusPatterns = {
  INIT: [
    'root:\\s*newNode',
    '\\broot\\b\\s*(?::=|=)\\s*(?:new |Trie|&|\\{|newNode|TrieNode)',
    'NewTrie\\(',
  ],
  // Insert and Search walk identical-looking lines, so each is anchored to the
  // method it belongs to.
  DOWN: TRIE_DESCEND.map((line) => [TRIE_INSERT, line as string] as const),
  ADD: [
    [TRIE_INSERT, 'newNode\\(\\)'],
    [TRIE_INSERT, 'computeIfAbsent|setdefault'],
    [TRIE_INSERT, 'children\\[ch\\w*\\]\\s*='],
  ],
  MARK: ['\\bis_?[Ee]nd\\s*=\\s*(?:true|True)\\b', '\\bend\\s*=\\s*true\\b'],
  MATCH: TRIE_DESCEND.map((line) => [TRIE_SEARCH, line as string] as const),
  MISS: [[TRIE_SEARCH, 'return\\s+(?:false|False)\\b']],
  FOUND: ['return\\s+\\w+\\.is_?[Ee]nd\\b', 'return\\s+\\w+\\.end\\b'],
  ABSENT: [
    'return\\s+\\w+\\.is_?[Ee]nd\\b',
    'return\\s+\\w+\\.end\\b',
    [TRIE_SEARCH, 'return\\s+(?:false|False)\\b'],
  ],
};

/**
 * A heap's SWAP is the one move in the set that two different helpers reach, so
 * its rules are gated on whether the step is talking about a parent (sift-up) or
 * a child (sift-down).
 */
const HEAP_OPERATIONS: MoveFocusPatterns = {
  INIT: ['(?:type|class)\\s+MinHeap\\b'],
  INSERT: ['=\\s*append\\(', '\\.append\\(\\s*value', '\\.add\\(\\s*value'],
  SIFTUP: ['\\b(?:p|parent)\\b\\s*(?::=|=)\\s*\\(\\s*(?:i|index)\\s*-\\s*1\\s*\\)'],
  SWAP: [
    {
      when: 'parent',
      then: ['\\[p\\]\\s*=', '\\[parent\\]\\s*,', 'swap\\(\\s*\\w+\\s*,\\s*parent'],
    },
    {
      when: 'child',
      then: ['\\[smallest\\]\\s*=', 'swap\\(\\s*\\w+\\s*,\\s*(?:i|index)\\s*,\\s*smallest'],
    },
  ],
  SIFTDOWN: ['\\bleft\\b.*2\\s*\\*', '\\bl\\s*,\\s*r\\s*,\\s*smallest\\b'],
  EXTRACT: ['\\b(?:min|minimum)\\b\\s*(?::=|=)\\s*.*(?:\\[0\\]|\\.get\\(\\s*0\\s*\\))'],
  MOVE: ['\\[0\\]\\s*=\\s*.*\\blast\\b', '\\.set\\(\\s*0\\s*,\\s*last'],
  DONE: ['return\\s+(?:min|minimum)\\b'],
};

/**
 * Animation id → per-move focus patterns, hand-curated for the classic
 * algorithms. See `animationCodeFocusAuto.generated.ts` for the other ~360
 * problems (batch-authored, one regex per move rather than the DRY helpers
 * below) and `focusLineForMove` for how the two sets combine — a hand-curated
 * entry always wins over an auto one for the same id.
 *
 * The imported set used to be absent on the grounds that its three frames were
 * "pattern / walkthrough / complexity" rather than statements. They are real
 * step-by-step walks now, so they are mapped like everything else; every
 * animation a problem can open carries a mapping, and
 * `animationCodeFocus.live.test.ts` holds that line.
 */
const FOCUS_BY_ANIMATION: Readonly<Record<string, MoveFocusPatterns>> = {
  'binary-search': BINARY_SEARCH,
  'binary-search-recursive': BINARY_SEARCH_RECURSIVE,
  'two-sum-sorted': TWO_SUM_SORTED,
  'bubble-sort': BUBBLE_SORT,
  'selection-sort': SELECTION_SORT,
  'insertion-sort': INSERTION_SORT,
  'merge-sort': MERGE_SORT,
  'quick-sort': QUICK_SORT,
  'heap-operations': HEAP_OPERATIONS,
  'heap-sort': HEAP_SORT,
  'longest-substring': LONGEST_SUBSTRING,
  'max-subarray-sum-k': MAX_SUBARRAY_SUM_K,
  'linked-list-cycle': LINKED_LIST_CYCLE,
  'reverse-linked-list': REVERSE_LINKED_LIST,
  'tree-traversals': TREE_TRAVERSALS,
  'interval-scheduling': INTERVAL_SCHEDULING,
  'union-find': UNION_FIND,
  'n-queens': N_QUEENS,
  trie: TRIE,
};

/**
 * True when this animation can drive the code panel's active line. `auto` is the
 * loaded auto table (its shard, or every shard); without it only hand-authored
 * mappings count.
 */
export function animationHasCodeFocus(
  animationId: string,
  auto: AutoFocusMap = NO_AUTO_FOCUS,
): boolean {
  return hasOwn(FOCUS_BY_ANIMATION, animationId) || hasOwn(auto, animationId);
}

/** Every animation id with an authored mapping — the contract tests read this. */
export function animationsWithCodeFocus(auto: AutoFocusMap = NO_AUTO_FOCUS): string[] {
  return [...new Set([...Object.keys(FOCUS_BY_ANIMATION), ...Object.keys(auto)])].sort();
}

const matcher = memoizePure((source: string): RegExp => {
  // An unparseable pattern must not take the dialog down with it — a focus
  // line is decoration over code that renders fine without one.
  try {
    return new RegExp(source);
  } catch {
    return /(?!)/;
  }
}, 2048);

function matchLine(pattern: FocusPattern, lines: readonly string[]): number {
  if (typeof pattern === 'string') {
    return lines.findIndex((line) => matcher(pattern).test(line));
  }
  const [anchor, target] = pattern;
  const from = lines.findIndex((line) => matcher(anchor).test(line));
  if (from < 0) return -1;
  const re = matcher(target);
  for (let i = from; i < lines.length; i++) {
    if (re.test(lines[i] ?? '')) return i;
  }
  return -1;
}

/**
 * 0-based index of the line this step is executing, or null when the animation
 * has no authored mapping (or the port on screen has no matching statement).
 * `auto` is the loaded auto table for the animation's shard, when it has landed.
 */
export function focusLineForMove(
  animationId: string,
  move: FocusMove | string | undefined,
  lines: readonly string[],
  auto: AutoFocusMap = NO_AUTO_FOCUS,
): number | null {
  const patterns = FOCUS_BY_ANIMATION[animationId] ?? auto[animationId];
  if (!patterns || !move) return null;
  const { type, caption } = typeof move === 'string' ? { type: move, caption: undefined } : move;
  const forMove = patterns[type] ?? patterns[type.toUpperCase()];
  if (!forMove) return null;
  for (const rule of forMove) {
    if (typeof rule === 'object' && !Array.isArray(rule) && 'when' in rule) {
      if (!caption || !matcher(rule.when).test(caption)) continue;
      for (const pattern of rule.then) {
        const hit = matchLine(pattern, lines);
        if (hit >= 0) return hit;
      }
      continue;
    }
    const hit = matchLine(rule as FocusPattern, lines);
    if (hit >= 0) return hit;
  }
  return null;
}

/** A function or method header: Go `func`, Python `def`, a Java method signature. */
const ENTRY_LINE =
  /^\s*(?:func\b|(?:async\s+)?def\s|(?:(?:public|private|protected|static|final|synchronized)\s+)*(?!(?:if|for|while|switch|return|new|else|catch|throw|try|do)\b)[\w<>[\],.?]+(?:\s*<[^>]*>)?\s+\w+\s*\([^;]*\)\s*(?:throws\s+[\w.,\s]+)?\{?\s*$)/;

/**
 * The line a replay starts on: the header of the function the first step runs
 * in. The first step then lights the walk from that header down to its own
 * statement, so the reader starts at the top of the code — the signature and
 * any guards above the setup — rather than three lines in.
 *
 * Without a focus line the header of the first function in the file is used.
 */
export function entryLineFor(lines: readonly string[], focusLine: number | null): number | null {
  const from = focusLine ?? lines.length - 1;
  for (let i = Math.min(from, lines.length - 1); i >= 0; i--) {
    if (ENTRY_LINE.test(lines[i] ?? '')) return i;
  }
  if (focusLine !== null) return null;
  const first = lines.findIndex((line) => ENTRY_LINE.test(line));
  return first >= 0 ? first : null;
}
