const formats = new Map<string, Intl.NumberFormat>();

function numberFormat(minDigits: number, maxDigits: number): Intl.NumberFormat {
  const key = `${minDigits}:${maxDigits}`;
  let format = formats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(undefined, {
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
    });
    formats.set(key, format);
  }
  return format;
}

/** A figure with the viewer's digit grouping, as `toLocaleString()` shows it. */
export const formatNumber = (value: number): string => numberFormat(0, 3).format(value + 0);

/** A figure with exactly `digits` decimals in the viewer's locale; never "-0". */
export const formatFixed = (value: number, digits: number): string =>
  numberFormat(digits, digits).format(value + 0);

/** "1 term", "3 terms": a count with the noun that agrees with it. */
export function countOf(count: number, one: string, many = `${one}s`): string {
  return `${formatNumber(count)} ${count === 1 ? one : many}`;
}

const ACRONYMS: Readonly<Record<string, string>> = {
  api: 'API',
  ast: 'AST',
  bfs: 'BFS',
  bst: 'BST',
  cas: 'CAS',
  cdn: 'CDN',
  cpu: 'CPU',
  crud: 'CRUD',
  css: 'CSS',
  dag: 'DAG',
  db: 'DB',
  dfs: 'DFS',
  dns: 'DNS',
  dp: 'DP',
  ds: 'DS',
  fifo: 'FIFO',
  gc: 'GC',
  gcd: 'GCD',
  gil: 'GIL',
  html: 'HTML',
  http: 'HTTP',
  https: 'HTTPS',
  id: 'ID',
  ids: 'IDs',
  io: 'I/O',
  jdk: 'JDK',
  json: 'JSON',
  jvm: 'JVM',
  lcm: 'LCM',
  lfu: 'LFU',
  lifo: 'LIFO',
  lru: 'LRU',
  n: 'N',
  oop: 'OOP',
  os: 'OS',
  pq: 'PQ',
  qps: 'QPS',
  ram: 'RAM',
  rpc: 'RPC',
  sla: 'SLA',
  slo: 'SLO',
  sql: 'SQL',
  tcp: 'TCP',
  tle: 'TLE',
  tls: 'TLS',
  ttl: 'TTL',
  udp: 'UDP',
  url: 'URL',
  utf: 'UTF',
  vcs: 'VCS',
  '1d': '1D',
  '2d': '2D',
  '3d': '3D',
  arraydeque: 'ArrayDeque',
  arraylist: 'ArrayList',
  bitset: 'BitSet',
  hashmap: 'HashMap',
  hashset: 'HashSet',
  linkedhashmap: 'LinkedHashMap',
  linkedlist: 'LinkedList',
  priorityqueue: 'PriorityQueue',
  stringbuilder: 'StringBuilder',
  treemap: 'TreeMap',
  treeset: 'TreeSet',
};

const KIT_PREFIX_RE = /^(?:go-tiny|golang-tiny|java-micro|python-micro|math-calc|algo|ds|design)-/;

/**
 * Turns a catalog item slug like `java-micro-safe-comparator-chaining` into a
 * readable label (`Safe comparator chaining`) while preserving acronyms.
 */
export function formatItemLabel(id: string): string {
  const stripped = id.replace(KIT_PREFIX_RE, '').trim();
  const words = (stripped || id)
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part, index) => {
      const lower = part.toLowerCase();
      const acronym = ACRONYMS[lower];
      if (acronym) return acronym;
      if (index === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
      return lower;
    });
  return words.join(' ') || id;
}

/**
 * Softens screaming ALL-CAPS pack glossary terms (`BARE NODE` → `Bare node`,
 * `CHOOSE, THEN UNDO` → `Choose, then undo`) while keeping mixed-case titles
 * (`ArrayDeque: Safe Null-Returning...`) and short acronyms (`BFS`, `FIFO`) intact.
 */
export function formatTermTitle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  const letters = trimmed.replace(/[^A-Za-z]/g, '');
  if (letters.length < 5 || letters !== letters.toUpperCase()) return trimmed;
  // Preserve short acronym-only labels such as "FIFO / LIFO".
  const tokens = trimmed.split(/(\s+|[/,():-]+)/);
  const wordTokens = tokens.filter((t) => /^[A-Z0-9]+$/.test(t));
  if (wordTokens.every((w) => w.toLowerCase() in ACRONYMS)) return trimmed;
  let seenWord = false;
  return tokens
    .map((token) => {
      if (!/[A-Za-z]/.test(token)) return token;
      const lower = token.toLowerCase();
      const acronym = ACRONYMS[lower];
      if (acronym && (token.length <= 4 || lower === 'crud' || lower === 'fifo' || lower === 'lifo')) {
        seenWord = true;
        return acronym;
      }
      if (!seenWord) {
        seenWord = true;
        return lower.charAt(0).toUpperCase() + lower.slice(1);
      }
      return lower;
    })
    .join('');
}

/** True when a table cell reads primarily as an asymptotic bound like `O(V + E)`. */
export function isComplexityText(text: string): boolean {
  return /^\s*O\([^)]+\)/.test(text) || /^\s*\u0398\(/.test(text) || /^\s*\u03A9\(/.test(text);
}
