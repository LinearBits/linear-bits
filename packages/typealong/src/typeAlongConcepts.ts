/**
 * Heuristic algorithm / concept detector for the Type-along "Concepts" tab.
 *
 * Given the solution source (plus the problem's own tags / complexity metadata),
 * it names the dominant algorithmic *pattern* (BFS, two pointers, DP…) and the
 * data-structure / technique *concepts* the code leans on, each with a one-line
 * blurb and a `glyph` id the renderer maps to a tiny inline diagram. It is pure
 * and pattern-based so it works with no per-problem authoring.
 */

export type ConceptGlyph =
  | 'graph'
  | 'tree'
  | 'queue'
  | 'stack'
  | 'array'
  | 'grid'
  | 'hashmap'
  | 'twoptr'
  | 'window'
  | 'binary'
  | 'dp'
  | 'heap'
  | 'linkedlist'
  | 'recursion'
  | 'sort'
  | 'math'
  | 'generic';

interface Concept {
  id: string;
  name: string;
  blurb: string;
  glyph: ConceptGlyph;
}

export interface AlgorithmBrief {
  /** The dominant pattern, e.g. "Breadth-First Search". Null when unclear. */
  pattern: string | null;
  /** One-line description of what the whole routine accomplishes. */
  summary: string | null;
  /** Building-block concepts the code uses, most salient first. */
  concepts: Concept[];
  /** Big-O labels lifted from the problem metadata (best-effort). */
  complexity: { time?: string; space?: string };
}

interface Rule {
  id: string;
  name: string;
  glyph: ConceptGlyph;
  blurb: string;
  /** Matches the (lower-cased) source. */
  test: RegExp;
  /** When set, marks this as a top-level *pattern* candidate with a priority. */
  patternRank?: number;
}

/**
 * Ordered detection rules. Patterns (with `patternRank`) double as concepts; the
 * highest-ranked matching pattern becomes `brief.pattern`.
 */
const RULES: Rule[] = [
  // ── Techniques / patterns ──────────────────────────────────────────────────
  {
    id: 'bfs',
    name: 'Breadth-First Search',
    glyph: 'queue',
    blurb: 'Explore a graph level by level using a FIFO queue.',
    test: /\b(bfs|queue|frontier)\b|collections\.deque|append\([a-z_]*q[a-z_]*,/,
    patternRank: 90,
  },
  {
    id: 'dfs',
    name: 'Depth-First Search',
    glyph: 'graph',
    blurb: 'Dive as deep as possible before backtracking — stack or recursion.',
    test: /\bdfs\b|\bbacktrack\b|visited\b.*recursion/,
    patternRank: 88,
  },
  {
    id: 'dp',
    name: 'Dynamic Programming',
    glyph: 'dp',
    blurb: 'Cache overlapping sub-problems in a table and build up the answer.',
    test: /\b(dp|memo|cache)\b|dp\[|memo\[|@lru_cache|lru_cache/,
    patternRank: 85,
  },
  {
    id: 'binary-search',
    name: 'Binary Search',
    glyph: 'binary',
    blurb: 'Halve a sorted search space each step to reach the answer fast.',
    test: /\bmid\b\s*[:=]|\blo\b.*\bhi\b|left\s*<=?\s*right|\bbisect\b|>>\s*1|\/\s*2\b|\(\s*low\s*\+\s*high\s*\)/,
    patternRank: 80,
  },
  {
    id: 'two-pointers',
    name: 'Two Pointers',
    glyph: 'twoptr',
    blurb: 'Walk two indices toward each other (or in step) across a sequence.',
    test: /\b(left|l)\b[\s\S]{0,40}\b(right|r)\b[\s\S]{0,60}(?:\+\+|-{2}|\+=|-=)|while\s+\w+\s*<\s*\w+/,
    patternRank: 70,
  },
  {
    id: 'sliding-window',
    name: 'Sliding Window',
    glyph: 'window',
    blurb: 'Grow and shrink a contiguous window while tracking its contents.',
    test: /\bwindow\b|\bright\b[\s\S]{0,80}\bleft\b\s*(?:\+=|\+\+)/,
    patternRank: 72,
  },
  {
    id: 'union-find',
    name: 'Union-Find',
    glyph: 'graph',
    blurb: 'Track connected components with find + union and path compression.',
    test: /\bunion\s*\(|\bfind\s*\(.*parent|\bparent\s*\[|\brank\s*\[/,
    patternRank: 78,
  },
  {
    id: 'greedy',
    name: 'Greedy',
    glyph: 'generic',
    blurb: 'Commit to the locally best choice at each step and never revisit.',
    test: /\bgreedy\b/,
    patternRank: 40,
  },
  // ── Data structures / building blocks (no patternRank) ─────────────────────
  {
    id: 'adjacency-list',
    name: 'Adjacency List',
    glyph: 'graph',
    blurb: 'Store each node’s neighbors in a list — the compact graph shape.',
    test: /\badj\b|adjacency|\bgraph\b|neighbou?rs?/,
  },
  {
    id: 'hashmap',
    name: 'Hash Map',
    glyph: 'hashmap',
    blurb: 'O(1) average lookups keyed by value — counts, seen-sets, indices.',
    test: /\bmap\[|\bdict\b|\{\}|hashmap|hashset|\bset\(|\bcounter\b|defaultdict|new Map\(|new Set\(/i,
  },
  {
    id: 'stack',
    name: 'Stack',
    glyph: 'stack',
    blurb: 'Last-in first-out — matching, monotonic scans, iterative DFS.',
    test: /\bstack\b|\.push\(|\.pop\(|append.*pop\(\)/,
  },
  {
    id: 'queue',
    name: 'Queue',
    glyph: 'queue',
    blurb: 'First-in first-out — the frontier for level-order processing.',
    test: /\bqueue\b|deque|popleft|\bq\b\s*=/,
  },
  {
    id: 'heap',
    name: 'Heap / Priority Queue',
    glyph: 'heap',
    blurb: 'Always pop the smallest (or largest) — Dijkstra, top-k, scheduling.',
    test: /\bheap|heapq|priorityqueue|\bpq\b/i,
  },
  {
    id: 'grid',
    name: 'Grid / Matrix',
    glyph: 'grid',
    blurb: 'A 2-D board walked by rows and columns, often with 4-way moves.',
    test: /\bgrid\b|\bmatrix\b|\bboard\b|\[i\]\[j\]|rows?\b.*cols?\b|\bdirections?\b/,
  },
  {
    id: 'linked-list',
    name: 'Linked List',
    glyph: 'linkedlist',
    blurb: 'Nodes chained by `.next` — reversal, cycle detection, merging.',
    test: /listnode|\.next\b|\bhead\b|dummy|->\s*next/,
  },
  {
    id: 'tree',
    name: 'Binary Tree',
    glyph: 'tree',
    blurb: 'Recurse over `.left` / `.right`; traverse in pre/in/post order.',
    test: /treenode|\.left\b|\.right\b|\broot\b/,
  },
  {
    id: 'prefix-sum',
    name: 'Prefix Sum',
    glyph: 'array',
    blurb: 'Pre-compute running totals so any range sum is one subtraction.',
    test: /\bprefix\b|\bpre\[|running.*sum|cumulative|\bpresum\b/,
  },
  {
    id: 'recursion',
    name: 'Recursion',
    glyph: 'recursion',
    blurb: 'A function that calls itself, shrinking the problem each time.',
    test: /\brecursion\b|\brecursive\b/,
  },
  {
    id: 'sorting',
    name: 'Sorting',
    glyph: 'sort',
    blurb: 'Order the data first so a linear scan can finish the job.',
    test: /\bsort\(|\.sort\b|sorted\(|sort\.slice/,
  },
];

// `func (r *T) name(`, `function name(`, `def name(`, `fn name(`.
const KEYWORD_DECL_RE = /\b(?:func|function|def|fn)\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*[(<[]/g;
// Java/C-family `Type name(params) {` at the start of a line.
const TYPED_DECL_RE =
  /^[ \t]*(?:(?:public|private|protected|static|final|synchronized|abstract)\s+)*([A-Za-z_][\w<>[\],.*& ]*?)\s+\**([A-Za-z_]\w*)\s*\(/gm;
const NOT_A_TYPE = new Set(['new', 'return', 'else', 'throw', 'yield', 'case', 'await']);
const NOT_A_NAME = new Set(['if', 'for', 'while', 'switch', 'catch', 'synchronized', 'return']);

/** Index just past the `)` matching the `(` at or after `from`, or -1. */
function afterParams(source: string, from: number): number {
  let depth = 0;
  for (let i = source.indexOf('(', from); i >= 0 && i < source.length; i += 1) {
    if (source[i] === '(') depth += 1;
    else if (source[i] === ')' && --depth === 0) return i + 1;
  }
  return -1;
}

/** Body after a signature ending at `from`: brace-matched, or indented for Python `def`. */
function functionBody(source: string, from: number, pythonic: boolean): string {
  if (pythonic) {
    const lineStart = source.lastIndexOf('\n', from) + 1;
    const indent = /^[ \t]*/.exec(source.slice(lineStart))![0].length;
    const lineEnd = source.indexOf('\n', from);
    if (lineEnd < 0) return source.slice(from);
    const body: string[] = [source.slice(from, lineEnd)];
    for (const line of source.slice(lineEnd + 1).split('\n')) {
      if (line.trim() && /^[ \t]*/.exec(line)![0].length <= indent) break;
      body.push(line);
    }
    return body.join('\n');
  }
  const open = source.indexOf('{', from);
  // A typed signature must open its body next (`int f(int x) {`); `foo(x);` is a call.
  if (open < 0 || /[;}]/.test(source.slice(from, open))) return '';
  let depth = 0;
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  return source.slice(open + 1);
}

/** Detect self-recursion: a defined function whose own body calls its name. */
function detectsRecursion(source: string): string | null {
  const decls: { name: string; at: number; pythonic: boolean }[] = [];
  for (const m of source.matchAll(KEYWORD_DECL_RE)) {
    decls.push({ name: m[1]!, at: m.index + m[0].length - 1, pythonic: m[0].startsWith('def') });
  }
  for (const m of source.matchAll(TYPED_DECL_RE)) {
    const type = m[1]!.trim().split(/\s+/).pop()!;
    if (NOT_A_TYPE.has(type) || NOT_A_NAME.has(m[2]!)) continue;
    decls.push({ name: m[2]!, at: m.index + m[0].length - 1, pythonic: false });
  }
  for (const { name, at, pythonic } of decls) {
    const signatureEnd = afterParams(source, at);
    if (signatureEnd < 0) continue;
    const body = functionBody(source, signatureEnd, pythonic);
    if (new RegExp(`\\b${name}\\s*\\(`).test(body)) return name;
  }
  return null;
}

const TAG_ALIASES: Record<string, Omit<Concept, 'id'>> = {
  bfs: {
    name: 'Breadth-First Search',
    glyph: 'queue',
    blurb: 'Level-order graph exploration with a queue.',
  },
  dfs: { name: 'Depth-First Search', glyph: 'graph', blurb: 'Go deep first, then backtrack.' },
  graph: { name: 'Graphs', glyph: 'graph', blurb: 'Nodes joined by edges.' },
  tree: { name: 'Trees', glyph: 'tree', blurb: 'Hierarchical nodes with children.' },
  'binary-tree': { name: 'Binary Tree', glyph: 'tree', blurb: 'Each node has up to two children.' },
  'dynamic-programming': {
    name: 'Dynamic Programming',
    glyph: 'dp',
    blurb: 'Cache sub-problem answers.',
  },
  dp: { name: 'Dynamic Programming', glyph: 'dp', blurb: 'Cache sub-problem answers.' },
  'two-pointers': {
    name: 'Two Pointers',
    glyph: 'twoptr',
    blurb: 'Two indices sweeping a sequence.',
  },
  'sliding-window': {
    name: 'Sliding Window',
    glyph: 'window',
    blurb: 'A moving contiguous range.',
  },
  'binary-search': {
    name: 'Binary Search',
    glyph: 'binary',
    blurb: 'Halve a sorted range each step.',
  },
  hashmap: { name: 'Hash Map', glyph: 'hashmap', blurb: 'Constant-time keyed lookups.' },
  'hash-table': { name: 'Hash Table', glyph: 'hashmap', blurb: 'Constant-time keyed lookups.' },
  heap: { name: 'Heap', glyph: 'heap', blurb: 'Always pop the extreme element.' },
  stack: { name: 'Stack', glyph: 'stack', blurb: 'Last-in, first-out.' },
  queue: { name: 'Queue', glyph: 'queue', blurb: 'First-in, first-out.' },
  greedy: { name: 'Greedy', glyph: 'generic', blurb: 'Take the best local choice.' },
  backtracking: { name: 'Backtracking', glyph: 'recursion', blurb: 'Try, recurse, undo.' },
  sorting: { name: 'Sorting', glyph: 'sort', blurb: 'Order the data first.' },
  'linked-list': { name: 'Linked List', glyph: 'linkedlist', blurb: 'Nodes chained by pointers.' },
  matrix: { name: 'Matrix', glyph: 'grid', blurb: 'A 2-D grid of cells.' },
  math: { name: 'Math', glyph: 'math', blurb: 'Numeric / arithmetic reasoning.' },
  string: { name: 'Strings', glyph: 'array', blurb: 'Character-sequence processing.' },
  array: { name: 'Arrays', glyph: 'array', blurb: 'Indexed linear storage.' },
  'union-find': { name: 'Union-Find', glyph: 'graph', blurb: 'Disjoint-set connectivity.' },
  recursion: { name: 'Recursion', glyph: 'recursion', blurb: 'A function calling itself.' },
};

/** Prettify an unknown tag slug for display ("bit-manipulation" → "Bit Manipulation"). */
function prettifyTag(tag: string): string {
  return tag
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/**
 * Analyse the solution and return a brief for the Concepts tab. `tags` and the
 * complexity labels come from the problem metadata and are folded in so authored
 * tags always surface even when the code is too terse to detect them.
 */
export function analyzeAlgorithm(
  source: string,
  opts: {
    tags?: readonly string[];
    timeLabel?: string | undefined;
    spaceLabel?: string | undefined;
  } = {},
): AlgorithmBrief {
  const lower = source.toLowerCase();
  const byId = new Map<string, Concept>();
  const add = (c: Concept) => {
    if (!byId.has(c.id)) byId.set(c.id, c);
  };

  let pattern: string | null = null;
  let bestRank = -1;

  for (const rule of RULES) {
    if (!rule.test.test(lower)) continue;
    add({ id: rule.id, name: rule.name, blurb: rule.blurb, glyph: rule.glyph });
    if (rule.patternRank != null && rule.patternRank > bestRank) {
      bestRank = rule.patternRank;
      pattern = rule.name;
    }
  }

  // Recursion is best detected structurally (self-call), not by keyword.
  if (detectsRecursion(source)) {
    add({
      id: 'recursion',
      name: 'Recursion',
      glyph: 'recursion',
      blurb: 'A function that calls itself, shrinking the problem each time.',
    });
    if (bestRank < 0) pattern = pattern ?? 'Recursion';
  }

  // Fold in authored tags — known aliases get a glyph + blurb, others a generic card.
  for (const raw of opts.tags ?? []) {
    const key = raw.toLowerCase().trim();
    const alias = TAG_ALIASES[key];
    if (alias) add({ id: key, ...alias });
    else if (key && !/^(easy|medium|hard)$/.test(key))
      add({
        id: key,
        name: prettifyTag(key),
        glyph: 'generic',
        blurb: 'A concept this problem exercises.',
      });
  }

  // Structures worth naming in the one-line summary, minus the pattern itself
  // (so we don't say "Breadth-First Search over breadth-first search …").
  const structures = describeStructures([...byId.values()].filter((c) => c.name !== pattern));
  const summary = pattern ? `${pattern}${structures ? ` over ${structures}` : ''}.` : null;

  return {
    pattern,
    summary,
    concepts: [...byId.values()],
    complexity: {
      ...(opts.timeLabel ? { time: opts.timeLabel } : {}),
      ...(opts.spaceLabel ? { space: opts.spaceLabel } : {}),
    },
  };
}

/** A short "an adjacency list and a queue" clause for the summary (may be empty). */
function describeStructures(concepts: Concept[]): string {
  const structural = concepts
    .filter((c) =>
      [
        'graph',
        'queue',
        'stack',
        'hashmap',
        'grid',
        'tree',
        'heap',
        'linkedlist',
        'array',
      ].includes(c.glyph),
    )
    .slice(0, 2)
    .map((c) => c.name.toLowerCase());
  if (structural.length === 0) return '';
  if (structural.length === 1) return `a ${structural[0]}`;
  return `${structural[0]} and ${structural[1]}`;
}
