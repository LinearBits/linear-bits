import { BROAD_MEMORY_PROFILES } from './broadMemoryProfiles';

type BroadMemoryCue =
  | 'broad-setup'
  | 'broad-loop'
  | 'broad-inner'
  | 'broad-gate'
  | 'broad-action'
  | 'broad-result';

export interface BroadMemoryNote {
  cue: BroadMemoryCue;
  title: string;
  detail: string;
  art: { asset: string; position: string; atlas: true };
}

const positions: Record<BroadMemoryCue, string> = {
  'broad-setup': '0% 0%',
  'broad-loop': '100% 0%',
  'broad-inner': '100% 0%',
  'broad-gate': '0% 100%',
  'broad-action': '100% 100%',
  'broad-result': '100% 100%',
};

const statement = (line: string) => {
  const code = line.trim();
  return (
    code &&
    !/^(?:\/\/|#|\/\*|\*\s|package\b|import\b|func\b|def\b|class\b|public\b|private\b|protected\b|\{|\}|\);?$)/.test(
      code,
    )
  );
};
const loop = (line: string) => /^(?:for\b|while\b)/.test(line.trim());
const branch = (line: string) => /^(?:if\b|elif\b|else\s+if\b|switch\b|case\b)/.test(line.trim());
// An `err != nil` bail-out guards the input plumbing, not a room decision.
const gate = (line: string) => branch(line) && !/\berr\s*!=\s*nil\b/.test(line);
const result = (line: string) => /^return\b/.test(line.trim());
const mutation = (line: string) => {
  if (loop(line) || branch(line) || result(line)) return false;
  return /:=|(?<![=!<>])=(?!=)|\+=|-=|\+\+|--|\b(?:append|push|add|enqueue)\s*\(/.test(line);
};
const indent = (line: string) => (line.match(/^[\t ]*/)?.[0] ?? '').replace(/\t/g, '  ').length;

const CONSTANT_NAMES = new Set([
  'true',
  'false',
  'True',
  'False',
  'nil',
  'None',
  'null',
  'undefined',
  'Infinity',
  'NaN',
  'inf',
  'int',
  'uint',
  'float',
  'math.MaxInt',
  'math.MaxInt32',
  'math.MaxInt64',
  'math.MinInt',
  'math.MinInt32',
  'math.MinInt64',
  'math.Inf',
  'Integer.MAX_VALUE',
  'Integer.MIN_VALUE',
  'Long.MAX_VALUE',
  'Long.MIN_VALUE',
  'Number.MAX_SAFE_INTEGER',
  'Number.MIN_SAFE_INTEGER',
  'Number.POSITIVE_INFINITY',
  'Number.NEGATIVE_INFINITY',
  'sys.maxsize',
]);

/** The counter a counting loop declares; undefined for a loop over data or a `while`. */
function indexVariable(line: string): string | undefined {
  const code = line.trim();
  return (
    /^for\s+(\w+)(?:\s*,\s*_)?\s*:=\s*range\b/.exec(code) ??
    /^for\s+(\w+)\s*:=[^;{]*;/.exec(code) ??
    /^for\s*\(\s*(?:(?:int|long|let|var|auto|size_t)\s+)?(\w+)\s*=[^;]*;/.exec(code) ??
    /^for\s+(\w+)\s+in\s+range\(/.exec(code)
  )?.[1];
}

/** Replaces each `head(…)` call with `0`, matching its parentheses. */
function dropCalls(expr: string, head: RegExp): string {
  let out = expr;
  for (let match = head.exec(out); match; match = head.exec(out)) {
    let depth = 1;
    let end = match.index + match[0].length;
    while (end < out.length && depth > 0) {
      if (out[end] === '(') depth++;
      else if (out[end] === ')') depth--;
      end++;
    }
    out = out.slice(0, match.index) + '0' + out.slice(end);
  }
  return out;
}

/**
 * True when an expression only sizes a fresh table or names a constant or the
 * loop's own counters, e.g. `make([]int, n)`, `[0] * (n + 1)`, `int(^uint(0) >> 1)`.
 */
function constantExpression(expr: string, names: ReadonlySet<string>): boolean {
  let value = expr.trim().replace(/'[^']*'|"[^"]*"|`[^`]*`/g, '0');
  for (let previous = ''; previous !== value;) {
    previous = value;
    value = value
      .replace(/^\[(.*)\s+for\s+\w+\s+in\s+range\(.*\)\]$/, '$1')
      .replace(/^\[(.*)\]\s*\*.+$/, '$1')
      .trim();
  }
  value = dropCalls(value, /\bmake\(/);
  value = dropCalls(value, /\bnew\s+[\w.]+(?:<[^>]*>)?\(/);
  value = value
    .replace(/\bnew\s+\w+(?:\[[^\]]*\])+/g, '0')
    .replace(/(?:\[\]|map\[[^\]]*\])[\w.*[\]]*\{\s*\}/g, '0')
    .replace(/\.fill\(/g, '+(')
    .replace(/\b0x[\da-f]+\b|\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?[lLfFdDn]?\b/gi, '0');
  const identifiers = value.match(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g) ?? [];
  return identifiers.every((name) => names.has(name) || CONSTANT_NAMES.has(name));
}

function initialisationStatement(code: string, names: Set<string>): boolean {
  const fill = /^Arrays\.fill\([^,]+,(.*)\)$/.exec(code);
  if (fill) return constantExpression(fill[1] ?? '', names);
  const assignment = /^([\w$.]+(?:\[[^\]]*\])*)\s*(:=|=|\+=|-=|\*=|\^=|\|=|&=)\s*(.+)$/.exec(code);
  if (!assignment) return false;
  const [, target = '', operator, value = ''] = assignment;
  if (!constantExpression(value, names)) return false;
  if (operator === ':=') names.add(target);
  return true;
}

/** A loop's body lines (an inline one-liner split on `;`) and its last line. */
function loopBody(lines: readonly string[], start: number): { body: string[]; end: number } {
  const header = (lines[start] ?? '').trim();
  const inline =
    /\{\s*(.+?)\s*\}$/.exec(header)?.[1] ?? /^for\s+.+\s+in\s+.+:\s*(\S.*)$/.exec(header)?.[1];
  if (inline) return { body: inline.split(';'), end: start };
  const body: string[] = [];
  let end = start;
  for (let index = start + 1; index < lines.length; index++) {
    const line = lines[index] ?? '';
    if (!line.trim()) continue;
    if (indent(line) <= indent(lines[start] ?? '')) {
      if (/^\}[;)]*$/.test(line.trim())) end = index;
      break;
    }
    body.push(line);
    end = index;
  }
  return { body, end };
}

/**
 * A counting loop that only fills a fresh table with constants or its own
 * counter (`for i := range dist { dist[i] = inf }`) prepares the room; it is
 * not the sweep. Returns the loop's last line when it is one.
 */
function initialisationLoopEnd(lines: readonly string[], start: number): number | undefined {
  const header = lines[start] ?? '';
  const counter = indexVariable(header);
  if (!counter) return undefined;
  const names = new Set([counter]);
  const { body, end } = loopBody(lines, start);
  let writes = 0;
  for (const line of body) {
    const code = line
      .trim()
      .replace(/[;{]\s*$/, '')
      .trim();
    if (!code || code === '}' || /^(?:\/\/|#)/.test(code)) continue;
    if (loop(code)) {
      const nested = indexVariable(code);
      if (!nested) return undefined;
      names.add(nested);
      continue;
    }
    if (!initialisationStatement(code, names)) return undefined;
    writes++;
  }
  return writes ? end : undefined;
}

function initialisationLines(lines: readonly string[]): ReadonlySet<number> {
  const skipped = new Set<number>();
  for (let index = 0; index < lines.length; index++) {
    if (!loop(lines[index] ?? '')) continue;
    const end = initialisationLoopEnd(lines, index);
    if (end === undefined) continue;
    for (let line = index; line <= end; line++) skipped.add(line);
    index = end;
  }
  return skipped;
}

/** An indexed slot, one nested index deep: `adj[u]`, `adj[e[0]]`, `g[a][b]`. */
const SLOT = String.raw`[\w$.]+(?:\[(?:[^[\]]|\[[^[\]]*\])+\])+`;
/** `adj[u] = append(adj[u], v)`, `top[u] = insertTop3(top[u], v, …)`. */
const SLOT_SELF_INSERT = new RegExp(
  String.raw`^(${SLOT})\s*=\s*(?:append|insert\w*|add\w*|push\w*)\(\s*(${SLOT})\s*,`,
  'i',
);
/** `adj[u].append(v)`, `graph.get(u).add(v)`, `g.computeIfAbsent(u, …).add(v)`. */
const SLOT_METHOD_INSERT = new RegExp(
  String.raw`^(?:${SLOT}|[\w$.]+\.(?:get|computeIfAbsent|setdefault)\(.*\))\.(?:append|add|push|addLast|offer)\(.*\)$`,
);
/** In-degree bookkeeping: `indeg[v]++`, `deg[v] += 1`, `inDeg[r] = len(ingredients[i])`. */
const SLOT_DEGREE = new RegExp(
  String.raw`^${SLOT}\s*(?:\+\+|--|[+-]=\s*1|=\s*(?:len\(.*\)|[\w$.\[\]]+\.(?:size\(\)|length)))$`,
);
/** Unpacking an edge: `u, v := e[0], e[1]`, `int u = e[0];`, `const [u, v] = e`. */
const EDGE_UNPACK =
  /^(?:(?:const|let|var|final|int|long|auto)\s+)*\[?\w+(?:\s*,\s*\w+)*\]?\s*:?=\s*\w+(?:\[\d+\])?(?:\s*,\s*\w+(?:\[\d+\])?)*$/;

function adjacencyInsert(code: string): boolean {
  const self = SLOT_SELF_INSERT.exec(code);
  return (self ? self[1] === self[2] : false) || SLOT_METHOD_INSERT.test(code);
}

/**
 * A loop that only turns the input into adjacency lists or in-degree counts
 * (`for _, e := range edges { adj[e[0]] = append(adj[e[0]], e[1]) }`) builds
 * the room; the sweep is the traversal after it. Returns the loop's last line
 * when it is one.
 */
function adjacencyBuildLoopEnd(lines: readonly string[], start: number): number | undefined {
  const { body, end } = loopBody(lines, start);
  let inserts = 0;
  for (const line of body) {
    const code = line
      .trim()
      .replace(/[;{]\s*$/, '')
      .trim();
    if (!code || code === '}' || /^(?:\/\/|#)/.test(code) || loop(code)) continue;
    if (adjacencyInsert(code)) inserts++;
    else if (!SLOT_DEGREE.test(code) && !EDGE_UNPACK.test(code)) return undefined;
  }
  return inserts ? end : undefined;
}

/**
 * The adjacency-build loops of a source, kept only while another loop is left
 * to carry the sweep: when building the lists is the whole solution, that loop
 * is the sweep.
 */
function adjacencyBuildLines(
  lines: readonly string[],
  skipped: ReadonlySet<number>,
): ReadonlySet<number> {
  const build = new Set<number>();
  for (let index = 0; index < lines.length; index++) {
    if (skipped.has(index) || !loop(lines[index] ?? '')) continue;
    const end = adjacencyBuildLoopEnd(lines, index);
    if (end === undefined) continue;
    for (let line = index; line <= end; line++) build.add(line);
    index = end;
  }
  const sweepLeft = lines.some(
    (line, index) => loop(line) && !skipped.has(index) && !build.has(index),
  );
  return sweepLeft ? build : new Set();
}

/**
 * Lines inside Go receiver methods (`func (h *minHeap) Pop() …`): the heap or
 * sort plumbing declared above the solution, never the room anchor.
 */
function methodBodies(lines: readonly string[]): ReadonlySet<number> {
  const inside = new Set<number>();
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? '';
    if (!/^func\s*\([^)]*\)\s*\w+\s*\(/.test(line) || /\}\s*$/.test(line)) continue;
    for (; index < lines.length && !/^\}/.test(lines[index] ?? ''); index++) inside.add(index);
  }
  return inside;
}

function mainLoopIndex(
  family: string,
  lines: readonly string[],
  skipped: ReadonlySet<number>,
): number | undefined {
  const loops = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line, index }) => loop(line) && !skipped.has(index));
  if (!loops.length) return undefined;
  // Kahn's topological order sweeps its ready queue, like a BFS.
  const preferred =
    family.includes('bfs-pool') || family.includes('topology-shop')
      ? /len\((?:q|queue)\)|while.*(?:q|queue)|queue\.length/i
      : family.includes('dfs-cave') || family.includes('clone-workshop')
        ? /(?:adj\[|neighbors|neighbours|neighbor|neighbour)/i
        : family.includes('shortest-path')
          ? /(?:len\((?:pq|heap|q)\)|heap|priority|while)/i
          : null;
  const picked = preferred && loops.find(({ line }) => preferred.test(line));
  if (picked) return picked.index;
  if (family.startsWith('dp/')) {
    const nested = loops.find(({ line, index }) => {
      const nextPeer = loops.find(
        (later) => later.index > index && indent(later.line) <= indent(line),
      );
      return loops.some(
        (later) =>
          later.index > index &&
          later.index < (nextPeer?.index ?? Infinity) &&
          indent(later.line) > indent(line),
      );
    });
    return (nested ?? loops.at(-1))?.index;
  }
  return loops[0]?.index;
}

function conditionDetail(line: string): string {
  const condition = line
    .trim()
    .replace(/^(?:if|elif|else\s+if|case)\s*/, '')
    .replace(/\s*\{\s*$/, '')
    .replace(/:\s*$/, '');
  return `The room's gate checks ${condition}. This branch opens only when that test holds.`;
}

function actionDetail(line: string): string {
  const code = line.trim().replace(/[;{]\s*$/, '');
  const assignment = /^(.*?)\s*(:=|\+=|-=|(?<![=!<>])=(?!=))\s*(.*)$/.exec(code);
  if (assignment) {
    const [, target = '', operator, value = ''] = assignment;
    if (operator === '+=') return `This move adds ${value.trim()} to ${target.trim()}.`;
    if (operator === '-=') return `This move subtracts ${value.trim()} from ${target.trim()}.`;
    return `This move writes ${target.trim()} from ${value.trim()}.`;
  }
  return `This move updates the room's working state: ${code}.`;
}

export function hasBroadMemoryNotes(itemId: string): boolean {
  return Object.prototype.hasOwnProperty.call(BROAD_MEMORY_PROFILES, itemId);
}

export function broadMemoryNotes(
  itemId: string,
  source: string,
): ReadonlyMap<number, BroadMemoryNote> {
  const notes = new Map<number, BroadMemoryNote>();
  if (!hasBroadMemoryNotes(itemId)) return notes;
  const profile = BROAD_MEMORY_PROFILES[itemId];
  if (!profile) return notes;
  const lines = source.split('\n');
  const usable = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => statement(line));
  if (!usable.length) return notes;
  const fills = initialisationLines(lines);
  const skipped = new Set([...fills, ...adjacencyBuildLines(lines, fills)]);
  const plumbing = methodBodies(lines);
  const primaryLoopIndex = mainLoopIndex(profile.family, lines, skipped);
  const firstLoop = usable.find(({ index }) => index === primaryLoopIndex);
  const firstGate =
    usable.find(({ line, index }) => gate(line) && (!firstLoop || index > firstLoop.index)) ??
    usable.find(({ line }) => gate(line));
  const nextPeerLoop =
    firstLoop &&
    usable.find(
      ({ line, index }) =>
        index > firstLoop.index && loop(line) && indent(line) <= indent(firstLoop.line),
    );
  const innerLoop =
    firstLoop &&
    usable.find(
      ({ line, index }) =>
        index > firstLoop.index &&
        index < (nextPeerLoop?.index ?? Infinity) &&
        loop(line) &&
        !skipped.has(index) &&
        indent(line) > indent(firstLoop.line),
    );
  const lastReturn = usable.findLast(({ line }) => result(line));
  const setup =
    usable.find(
      ({ line, index }) =>
        mutation(line) &&
        !skipped.has(index) &&
        !plumbing.has(index) &&
        index < (firstLoop?.index ?? firstGate?.index ?? Infinity),
    ) ??
    (!firstLoop
      ? (usable.find(({ line, index }) => mutation(line) && !skipped.has(index)) ?? usable[0])
      : undefined);
  const action =
    usable.find(
      ({ line, index }) =>
        mutation(line) &&
        !skipped.has(index) &&
        index > (innerLoop?.index ?? firstLoop?.index ?? setup?.index ?? -1) &&
        index !== setup?.index &&
        index !== lastReturn?.index,
    ) ??
    usable.find(
      ({ line, index }) =>
        mutation(line) &&
        !skipped.has(index) &&
        index > (firstLoop?.index ?? setup?.index ?? -1) &&
        index !== setup?.index &&
        index !== lastReturn?.index,
    );
  const asset = `${profile.family.replace('/', '-')}-panels.webp`;
  const add = (index: number | undefined, cue: BroadMemoryCue, title: string, detail: string) => {
    if (index == null || notes.has(index)) return;
    const waterPosition =
      itemId === 'prep-arrays-trap-most-water' &&
      ['broad-gate', 'broad-action', 'broad-result'].includes(cue)
        ? '100% 0%'
        : itemId === 'prep-arrays-trap-rain-water' && ['broad-action', 'broad-result'].includes(cue)
          ? '0% 100%'
          : undefined;
    notes.set(index, {
      cue,
      title,
      detail,
      art: { asset, position: waterPosition ?? positions[cue], atlas: true },
    });
  };
  add(setup?.index, 'broad-setup', `${profile.title} · room anchor`, profile.room);
  add(
    firstLoop?.index,
    'broad-loop',
    'Sweep · main loop',
    `Keep this room rule through each turn: ${profile.invariant}`,
  );
  add(
    innerLoop?.index,
    'broad-inner',
    'Search inside · inner loop',
    `Each inner turn tests another candidate while the outer state stays in place. ${profile.invariant}`,
  );
  add(firstGate?.index, 'broad-gate', 'Decision gate', conditionDetail(firstGate?.line ?? ''));
  add(action?.index, 'broad-action', 'Change the state', actionDetail(action?.line ?? ''));
  add(lastReturn?.index, 'broad-result', 'Carry the invariant home', profile.invariant);
  return new Map([...notes].sort(([a], [b]) => a - b));
}
