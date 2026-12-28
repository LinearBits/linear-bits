import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
/**
 * Language token tables for the static solution reader.
 *
 * Every entry here becomes a claim the review surface makes out loud, so the
 * tables stay deliberately narrow: a construct is listed only when its cost is
 * unambiguous in Go, Python and Java (the three languages the studio runs). An
 * unlisted construct makes the reader *less* certain rather than wrong — see
 * {@link ./complexity} for how that flows into the reported confidence.
 */
import type { ProgrammingLanguage } from '@/lib/programmingLanguage';

/** Loop headers. Go has only `for`; Python and Java add `while` / `do`. */
export const LOOP_HEAD_RE = /^(?:for|while|do)\b/;

const EACH_CALL = String.raw`\.(?:forEach|map|filter|reduce|some|every|flatMap|find|findIndex)\s*\(.*(?:=>|->|::|\bfunction\b)`;

/** `items.forEach((x) => {`: a callback block runs once per element, like a loop body. */
export const CALLBACK_LOOP_RE = new RegExp(`${EACH_CALL}.*\\{\\s*$`);

/** `items.map((x) => x * 2)` on one line: the same pass with no block to nest in. */
export const EACH_CALL_RE = new RegExp(EACH_CALL);

/** One `for … in` clause of a Python comprehension, except over a literal `range(26)`. */
const COMPREHENSION_CLAUSE_RE = /\bfor\s+[\w\s,()]+?\s+in\s+(?!range\(\s*\d+\s*\))/g;

/** Passes a Python comprehension or generator makes; 0 when the line has none. */
export function comprehensionPasses(text: string): number {
  if (LOOP_HEAD_RE.test(text) || !/[[({].*\bfor\b/.test(text)) return 0;
  return text.match(COMPREHENSION_CLAUSE_RE)?.length ?? 0;
}

/** Python's `[0] * n`. The list must open here: `nums[i] * k` is a product. */
const REPEATED_LIST_RE = /(?:^|[=(,:[]|\breturn)\s*\[[^\]]*\]\s*\*\s*\(?\s*(?:len\s*\(|[A-Za-z_])/;

/** Storage sized by a variable: `new int[n]`, `new Array(n)`. */
const SIZED_ALLOCATION_RES: readonly RegExp[] = [
  /\bnew\s+\w+\s*\[\s*[^\]\d\s]/,
  /\bnew\s+Array(?:<[^>]*>)?\s*\(\s*[A-Za-z_]/,
];

export function allocatesByInput(text: string, language: ProgrammingLanguage | null): boolean {
  if (SIZED_ALLOCATION_RES.some((re) => re.test(text))) return true;
  if (language !== 'python') return false;
  if (REPEATED_LIST_RE.test(text)) return true;
  return /[[{][^\]}]*\bfor\b/.test(text) && comprehensionPasses(text) > 0;
}

/**
 * `for i := 0; i < 26; i++` / `for (int i = 0; i < 4; i++)` — literal upper
 * bound. Only `<`/`<=`: accepting `>`/`>=` made every countdown to zero
 * (`i >= 0;`, `while (n > 0)`) read as a fixed sweep, so a nested reverse scan
 * was reported as O(1).
 */
const LITERAL_BOUND_RE = /<=?\s*-?\d+\s*[;)]/;
/** `range(26)` / `range(1, 27)` — every argument a literal. */
const LITERAL_RANGE_RE = /\brange\(\s*-?\d+\s*(?:,\s*-?\d+\s*)*\)/;
/** Iterating a string literal — string bodies are blanked to `""` by the scanner. */
const LITERAL_ITERABLE_RE = /(?:range|in|:)\s*""/;

/**
 * A loop whose trip count cannot grow with the input — an alphabet sweep, the
 * four grid directions, a fixed bit width. Counting these toward nesting is the
 * single biggest source of bogus "O(n²)" verdicts, so they are excluded.
 */
export function isConstantBoundLoop(
  header: string,
  constantCollections: ReadonlySet<string>,
): boolean {
  if (LITERAL_BOUND_RE.test(header)) return true;
  if (LITERAL_RANGE_RE.test(header)) return true;
  if (LITERAL_ITERABLE_RE.test(header)) return true;
  for (const name of constantCollections) {
    if (constantBoundPattern(name).test(header)) return true;
  }
  return false;
}

function constantBoundPattern(name: string): RegExp {
  return new RegExp(`(?:range|in|:)\\s*${escapeRegExp(name)}\\b`);
}

const TYPE_NOISE_RE = /\b(?:int|long|string|str|rune|byte|char|float|double|bool|boolean|new)\b/g;

/**
 * Name of a variable bound to a *fixed* literal table (`dirs := [][]int{{0,1},…}`,
 * `VOWELS = "aeiou"`), or null. Every element must be a literal: a single
 * identifier on the right means the size could scale with the input, and calling
 * such a loop constant would silently understate the learner's complexity.
 */
export function declaresConstantCollection(text: string): string | null {
  const match = /^(?:\w[\w<>[\].,]*\s+)?([A-Za-z_]\w*)\s*(?::=|=)\s*(.+)$/.exec(text);
  if (!match) return null;
  const [, name, rhs] = match as unknown as [string, string, string];
  if (rhs.trim() === '""') return name;
  const open = rhs.search(/[[{(]/);
  if (open < 0) return null;
  const prefix = rhs.slice(0, open);
  if (!/^(?:new\s+[\w<>]*(?:\[\s*\])*\s*|\[\][\w[\]]*\s*|[\w<>[\]]*\s*)$/.test(prefix)) return null;
  const body = rhs.slice(open).replace(TYPE_NOISE_RE, '');
  if (/[A-Za-z_]/.test(body)) return null;
  return /\d/.test(body) ? name : null;
}

export type StructureKind = 'map' | 'set' | 'list' | 'heap' | 'deque';

/**
 * Declaration shapes we can attribute to a named variable. Used to decide
 * whether a `contains` probe is constant-time or a linear scan — the distinction
 * the whole "linear scan inside a loop" observation rests on.
 */
export const STRUCTURE_DECLARATIONS: readonly { kind: StructureKind; re: RegExp }[] = [
  // Go
  { kind: 'map', re: /\b([A-Za-z_]\w*)\s*:?=\s*(?:make\()?map\[/ },
  { kind: 'list', re: /\b([A-Za-z_]\w*)\s*:?=\s*(?:make\()?\[\]/ },
  { kind: 'heap', re: /\b([A-Za-z_]\w*)\s*:?=\s*&?\w*(?:Heap|PriorityQueue)\b/ },
  // Python
  { kind: 'set', re: /\b([A-Za-z_]\w*)\s*=\s*set\(/ },
  { kind: 'map', re: /\b([A-Za-z_]\w*)\s*=\s*(?:dict\(|defaultdict\(|Counter\(|\{\s*\})/ },
  { kind: 'list', re: /\b([A-Za-z_]\w*)\s*=\s*(?:list\(|\[\s*\])/ },
  { kind: 'deque', re: /\b([A-Za-z_]\w*)\s*=\s*deque\(/ },
  // Java
  { kind: 'set', re: /\b([A-Za-z_]\w*)\s*=\s*new\s+\w*(?:HashSet|TreeSet|LinkedHashSet)\b/ },
  { kind: 'map', re: /\b([A-Za-z_]\w*)\s*=\s*new\s+\w*(?:HashMap|TreeMap|LinkedHashMap)\b/ },
  { kind: 'list', re: /\b([A-Za-z_]\w*)\s*=\s*new\s+\w*(?:ArrayList|LinkedList)\b/ },
  { kind: 'heap', re: /\b([A-Za-z_]\w*)\s*=\s*new\s+PriorityQueue\b/ },
  { kind: 'deque', re: /\b([A-Za-z_]\w*)\s*=\s*new\s+ArrayDeque\b/ },
];

export const SORT_CALL_RE =
  /\b(?:sort\.(?:Slice|SliceStable|Ints|Strings|Float64s|Sort|Stable)|slices\.Sort\w*|sorted|Arrays\.(?:sort|parallelSort)|Collections\.sort)\s*\(|\.sort\s*\(/;

export const HEAP_USE_RE = /\bheapq\.|\bheap\.(?:Push|Pop|Init)\b|\bPriorityQueue\b/;
export const MEMO_RE = /\b(?:memo|dp|lru_cache|functools\.cache)\b/;
export const TRAVERSAL_RE = /\b(?:queue|deque|bfs|dfs|adj|neighbors|neighbours)\b/;
export const STACK_RE = /\bstack\b/;
export const TWO_POINTER_HINT_RE = /\b(?:left|right|lo|hi|slow|fast)\b/;

/** A genuine binary search needs both ends and a midpoint, not just a halving. */
export function looksLikeBinarySearch(text: string): boolean {
  return (
    /\bmid\b/.test(text) && /\b(?:lo|low|left)\b/.test(text) && /\b(?:hi|high|right)\b/.test(text)
  );
}

export interface OpRule {
  id: string;
  label: string;
  re: RegExp;
  /** Restrict to languages where the cost claim actually holds. */
  languages?: readonly ProgrammingLanguage[];
}

/**
 * Operations whose cost is linear in their receiver whatever the receiver is.
 * `contains`-style probes are NOT here — those depend on the receiver's type and
 * are resolved separately against the declared structures above.
 */
export const UNCONDITIONAL_LINEAR_OPS: readonly OpRule[] = [
  {
    id: 'index-of',
    label: 'an index-of scan',
    re: /\.(?:indexOf|lastIndexOf)\s*\(|\.index\s*\(\s*[^)\s]/,
  },
  { id: 'count', label: 'a count pass', re: /\.count\s*\(\s*[^)\s]/ },
  {
    id: 'strings-search',
    label: 'a substring search',
    re: /\bstrings\.(?:Contains|Index|LastIndex)\s*\(/,
  },
  { id: 'slices-scan', label: 'a slice scan', re: /\bslices\.(?:Contains|Index)\s*\(/ },
  {
    id: 'aggregate',
    label: 'a whole-collection aggregate',
    re: /(?:^|[^.\w])(?:sum|max|min)\s*\(\s*[A-Za-z_]\w*\s*\)/,
    languages: ['python'],
  },
  {
    id: 'front-pop',
    label: 'a pop from the front of a list',
    re: /\.pop\s*\(\s*0\s*\)|\.remove\s*\(\s*0\s*\)/,
  },
];

/** Calls that duplicate a whole collection or string. */
export const COPY_OPS: readonly OpRule[] = [
  { id: 'go-copy', label: 'a slice copy', re: /(?:^|[^.\w])copy\s*\(/, languages: ['go'] },
  {
    id: 'java-copy',
    label: 'a string or array copy',
    re: /\.substring\s*\(|\.toCharArray\s*\(\s*\)|Arrays\.copyOf\s*\(/,
    languages: ['java'],
  },
  {
    id: 'py-slice',
    label: 'a slice copy',
    re: /\[\s*[A-Za-z_0-9+\-* ]*\s*:\s*[A-Za-z_0-9+\-* ]*\s*\]/,
    languages: ['python'],
  },
  {
    id: 'materialize',
    label: 'a collection rebuild',
    re: /(?:^|[^.\w])(?:list|set|dict|tuple)\s*\(\s*[A-Za-z_]\w*\s*\)/,
    languages: ['python'],
  },
  {
    id: 'java-materialize',
    label: 'a collection rebuild',
    re: /new\s+(?:ArrayList|HashSet|HashMap)\s*<[^>]*>\s*\(\s*[A-Za-z_]/,
    languages: ['java'],
  },
];

/**
 * `out += piece` where the right-hand side is provably textual. Restricted to
 * that shape because `total += n` on an integer is free, and mislabelling it
 * would be exactly the kind of confident-but-wrong note this feature must not
 * emit.
 */
export const STRING_CONCAT_RE =
  /^[A-Za-z_]\w*\s*\+=\s*(?:""|string\s*\(|str\s*\(|String\.valueOf\s*\(|\w+\.(?:substring|charAt)\s*\()/;

export function opApplies(rule: OpRule, language: ProgrammingLanguage | null): boolean {
  if (!rule.languages) return true;
  return language !== null && rule.languages.includes(language);
}
