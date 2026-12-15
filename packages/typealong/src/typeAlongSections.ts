/**
 * Heuristic *section* analyser for the Type-along surface.
 *
 * Where {@link explainLine} narrates a single line, `sectionize` groups the
 * whole solution into a handful of logical **sections** — "Guard the input",
 * "Build the adjacency list", "Breadth-first traversal", "Return the result" —
 * each with a title, a plain-English summary, and a few micro-steps. The point
 * is memorisation: a learner types the code while the current section is named
 * and its intent spelled out, so the shape of the algorithm sticks.
 *
 * It is purely pattern-based (Go / Python / JS-TS / Java / C-family) and pure,
 * so it needs no per-problem authoring and is unit-testable in isolation. The
 * returned sections *tile* the source with no gaps — every line belongs to
 * exactly one section — so the renderer can paint a contiguous band per section.
 */
import { escapeRegExp } from './internal';

export type SectionKind =
  | 'signature'
  | 'guard'
  | 'setup'
  | 'build'
  | 'loop'
  | 'traverse'
  | 'branch'
  | 'return'
  | 'update'
  | 'block';

export interface CodeSection {
  /** 0-based inclusive line range into the (normalized) source. */
  startLine: number;
  endLine: number;
  kind: SectionKind;
  /** Short title, e.g. "Build the adjacency list". */
  title: string;
  /** One-line plain-English summary of what the block accomplishes. */
  summary: string;
  /** Ordered micro-steps for memorisation (may be empty). */
  steps: string[];
}

interface LineMeta {
  index: number;
  text: string; // trimmed
  indent: number; // leading whitespace measured in columns (tab = 4)
  blank: boolean;
}

/** A raw statement unit — a head line plus its (deeper-indented) body. */
type LoopKind = 'range' | 'count' | 'cond';

interface Unit {
  head: LineMeta;
  body: LineMeta[]; // nonblank body lines only, trimmed
  role: SectionKind;
  /** Primary variable the unit declares / drives, when detectable. */
  varName: string | null;
  /** Condition / collection expression pulled from the head, when present. */
  expr: string | null;
  /** For loops only: the flavour of loop, so a range-fill isn't read as a drain. */
  loopKind: LoopKind | null;
}

const TAB = 4;

function indentOf(raw: string): number {
  let cols = 0;
  for (const ch of raw) {
    if (ch === ' ') cols += 1;
    else if (ch === '\t') cols += TAB;
    else break;
  }
  return cols;
}

/** Continuation heads that belong to the statement above (else / case / chain). */
function isContinuation(text: string): boolean {
  return /^(?:\}?\s*else\b|elif\b|case\b|default\s*:|catch\b|finally\b|\.\w)/.test(text);
}

/** A line that only closes brackets — never starts a fresh section. */
function isPureCloser(text: string): boolean {
  return /^[)}\];,]+;?$/.test(text);
}

function isBlockOpener(text: string): boolean {
  return /^(?:func|function|def|fn|class|struct|interface|impl|public|private|protected|static|async)\b/.test(
    text,
  );
}

/** A declaration line that opens a body: `func f(…) {`, `def f(…):`, `class C {`. */
function opensBlock(text: string): boolean {
  return (
    /[:{]\s*$/.test(text) &&
    (isBlockOpener(text) || /^\w[\w\s*<>,.&]*\([^)]*\)\s*[:{]\s*$/.test(text))
  );
}

/** `if (…) {` / `for (…) {` also read as `name(…) {` — they are statements, not wrappers. */
function isControlHead(text: string): boolean {
  return /^(?:if|for|while|switch|else|try|do|with|catch|synchronized)\b/.test(text);
}

function isCommentLine(text: string): boolean {
  return /^(?:\/\/|#|\/\*|\*)/.test(text);
}

/** Strip a trailing `{` / `:` and inline comment noise from a head line. */
function cleanExpr(expr: string): string {
  return expr
    .replace(/\s*\{?\s*$/, '')
    .replace(/\s*\/\/.*$/, '')
    .replace(/\s*#.*$/, '')
    .trim();
}

/** Variable declared on a setup/assign line, if any. */
function declaredVar(text: string): string | null {
  let m =
    text.match(/^([A-Za-z_]\w*)\s*:?=(?![=>])/) || // x := / x =
    text.match(/^(?:const|let|var|val|final)\s+([A-Za-z_]\w*)/) || // let x / var x
    text.match(/^[A-Za-z_][\w<>[\]*.]*\s+([A-Za-z_]\w*)\s*=(?![=>])/); // T x = (C/Java)
  if (m) return m[1] ?? null;
  // Indexed / member assignment target: adj[i] = …  |  obj.x = …
  m = text.match(/^([A-Za-z_]\w*)(?:\[[^\]]*\]|\.\w+)+\s*(?:[+\-*/%]?=)(?![=>])/);
  return m ? (m[1] ?? null) : null;
}

/** True when the line initialises a container (make / literal / new). */
function isContainerInit(text: string): boolean {
  return /(?::?=)\s*(?:make\(|new\b|\[|\{|map\[|\bdict\(|\bset\(|\blist\(|\[\]|Array|deque|defaultdict|Counter)/.test(
    text,
  );
}

// sectionize() asks this per unit for every reference solution the echo
// extractor walks, so each variable's patterns are compiled once.
const WRITE_PATTERNS = new Map<string, readonly [RegExp, RegExp, RegExp]>();

function writePatterns(varName: string): readonly [RegExp, RegExp, RegExp] {
  let patterns = WRITE_PATTERNS.get(varName);
  if (!patterns) {
    const v = escapeRegExp(varName);
    patterns = [
      new RegExp(`\\b${v}\\s*(?:\\[[^\\]]*\\])+\\s*(?:[+\\-*/%]?=)(?![=>])`),
      new RegExp(
        `append\\(\\s*${v}\\b|\\b${v}\\s*=\\s*append|\\b${v}\\.(?:push|append|add|set|put|offer|addLast|push_back)\\b`,
      ),
      new RegExp(`^${v}\\s*=(?![=>])`),
    ];
    if (WRITE_PATTERNS.size >= 512) WRITE_PATTERNS.clear();
    WRITE_PATTERNS.set(varName, patterns);
  }
  return patterns;
}

/** True when a body writes into `varName` (indexed assign / append / push). */
function writesVar(varName: string, lines: LineMeta[]): boolean {
  const [idx, app, reassign] = writePatterns(varName);
  return lines.some((l) => idx.test(l.text) || app.test(l.text) || reassign.test(l.text));
}

/** Classify a head line into a role plus its salient var / expression. */
function classifyHead(text: string): {
  role: SectionKind;
  varName: string | null;
  expr: string | null;
  loopKind: LoopKind | null;
} {
  const base = { varName: null, expr: null, loopKind: null } as const;
  if (isBlockOpener(text)) return { role: 'signature', ...base };

  let m = text.match(/^return\b\s*(.*)$/);
  if (m)
    return { role: 'return', varName: null, expr: cleanExpr(m[1] ?? '') || null, loopKind: null };

  // For-each / range loop — expr is the collection being walked.
  m = text.match(/^for\s+.+?\s+(?::=\s*range|in)\s+(.+?)\s*[:{]?\s*$/);
  if (m)
    return { role: 'loop', varName: null, expr: cleanExpr(m[1] ?? '') || null, loopKind: 'range' };
  // C-style counting loop (init; cond; step).
  m = text.match(/^for\s*\(?\s*[^;]+;\s*([^;]+);\s*[^){]+\)?\s*\{?$/);
  if (m)
    return { role: 'loop', varName: null, expr: cleanExpr(m[1] ?? '') || null, loopKind: 'count' };
  // Bare condition loop (Go `for cond`, `while cond`) — a drain candidate.
  m = text.match(/^(?:for|while)\b\s*\(?\s*(.*?)\)?\s*[:{]?\s*$/);
  if (m)
    return { role: 'loop', varName: null, expr: cleanExpr(m[1] ?? '') || null, loopKind: 'cond' };

  // Conditionals
  m = text.match(/^\}?\s*else\s+if\s*\(?\s*(.+?)\)?\s*[:{]?\s*$/);
  if (m)
    return { role: 'branch', varName: null, expr: cleanExpr(m[1] ?? '') || null, loopKind: null };
  m = text.match(/^if\s*\(?\s*(.+?)\)?\s*[:{]?\s*$/);
  if (m)
    return { role: 'branch', varName: null, expr: cleanExpr(m[1] ?? '') || null, loopKind: null };
  if (/^\}?\s*else\b/.test(text)) return { role: 'branch', ...base };

  // Declarations / assignments
  const v = declaredVar(text);
  if (v) {
    const container = isContainerInit(text);
    return { role: container ? 'build' : 'setup', varName: v, expr: null, loopKind: null };
  }

  // Bare call
  if (/^[A-Za-z_][\w.]*\(.*\)\s*;?\s*$/.test(text)) return { role: 'update', ...base };

  return { role: 'block', ...base };
}

/** Detect whether a loop head drains a queue / stack (`len(q)>0`, `while stack`). */
function isDrainLoop(unit: Unit): boolean {
  if (unit.role !== 'loop' || unit.loopKind !== 'cond') return false;
  const e = unit.expr ?? '';
  return /len\(\s*\w+\s*\)\s*(?:>|!=|>=)\s*0|\.(?:size|length)\s*\(?\)?\s*(?:>|!=)|!\s*\w+\.empty|^(?:queue|stack|q|heap|pq|frontier)$/i.test(
    e,
  );
}

const containerNoun = (name: string): string | null => {
  const n = name.toLowerCase();
  if (/^(adj|graph|g|neighbou?rs?|edges?|adjacency)$/.test(n)) return 'adjacency list';
  if (/^(dist|distance|dists|depth|level|levels)$/.test(n)) return 'distance map';
  if (/^(visited|seen|vis|used|mark|marked)$/.test(n)) return 'visited set';
  if (/^(dp|memo|cache|tab|table|opt)$/.test(n)) return 'DP table';
  if (/^(q|queue|bfs|frontier|nextq)$/.test(n)) return 'queue';
  if (/^(stack|st|stk|dfs)$/.test(n)) return 'stack';
  if (/^(res|ans|result|out|output|ret|answer)$/.test(n)) return 'result';
  if (/^(heap|pq|minheap|maxheap|pqueue)$/.test(n)) return 'heap';
  if (/^(count|cnt|freq|counter|counts|tally|hist)$/.test(n)) return 'count map';
  if (/^(parent|par|uf|root|roots|ds)$/.test(n)) return 'union-find parents';
  if (/^(prefix|pre|pref|prefsum|acc|running)$/.test(n)) return 'prefix sums';
  if (/^(window|win)$/.test(n)) return 'window';
  if (/^(map|dict|lookup|index|idx|pos|positions|hash|seenmap)$/.test(n)) return 'lookup map';
  return null;
};

/** Article-friendly reference to a section's variable ("the queue" / "`x`"). */
function subject(name: string | null): string {
  if (!name) return 'the state';
  const noun = containerNoun(name);
  return noun ? `the ${noun}` : `\`${name}\``;
}

/** What a fill loop iterates, phrased for a step ("every edge"). */
function fillSource(expr: string | null): string {
  if (!expr) return 'each item';
  const coll = expr.replace(/^.*\b(?:range|in)\s+/, '').trim() || expr;
  const noun = containerNoun(coll);
  if (/edges?/i.test(coll)) return 'every edge';
  if (noun) return `${noun === 'result' ? 'the result' : `the ${noun}`}`;
  return `every item of \`${coll}\``;
}

/** Build the human description for a merged section. */
function describe(units: Unit[]): Pick<CodeSection, 'kind' | 'title' | 'summary' | 'steps'> {
  const head = units[0]!;
  const bodyAll = units.flatMap((u) => [u.head, ...u.body]);

  // ── Signature ─────────────────────────────────────────────────────────────
  if (head.role === 'signature') {
    const m = head.head.text.match(/^(?:func|function|def|fn)\s+([A-Za-z_]\w*)/);
    const name = m?.[1];
    return {
      kind: 'signature',
      title: 'Function signature',
      summary: name
        ? `Declare \`${name}\` and the inputs it works on.`
        : 'Declare the function and its inputs.',
      steps: [],
    };
  }

  // ── Guard / early exit ─────────────────────────────────────────────────────
  const hasEarlyExit = bodyAll.some((l) => /^(return|break|continue|throw|raise)\b/.test(l.text));
  if (head.role === 'branch' && hasEarlyExit && head.expr) {
    return {
      kind: 'guard',
      title: 'Guard the input',
      summary: `Handle the edge case \`${head.expr}\` up front and bail out before the main work.`,
      steps: collectSteps(units),
    };
  }

  // ── Traversal loop (BFS / DFS / drain) — wins even when a queue init is the
  //    section anchor, because the drain loop is what the block is really about.
  const drainLoop = units.find(isDrainLoop);
  if (drainLoop) {
    const touchesGraph = bodyAll.some((l) =>
      /\b(adj|graph|neighbou?rs?|node|edge)\b/i.test(l.text),
    );
    const usesStack = bodyAll.some((l) => /\b(stack|stk)\b/i.test(l.text));
    const usesQueue = bodyAll.some((l) => /\b(q|queue|frontier)\b/i.test(l.text));
    if (touchesGraph || usesQueue || usesStack) {
      const bfs = usesQueue && !usesStack;
      const source = usesStack ? 'the stack' : 'the queue';
      return {
        kind: 'traverse',
        title: bfs
          ? 'Breadth-first traversal'
          : usesStack
            ? 'Depth-first traversal'
            : 'Traverse the frontier',
        summary: `Pull the next node off ${source} and relax every unvisited neighbor until the frontier is empty.`,
        steps: dedupe([
          `Take the next node off ${source}`,
          'Look at each of its neighbors',
          'Record and enqueue any not seen yet',
        ]),
      };
    }
    return {
      kind: 'traverse',
      title: `Drain ${subject(firstIdentIn(drainLoop.expr))}`,
      summary: `Keep processing until ${drainLoop.expr ? `\`${drainLoop.expr}\`` : 'the container'} is exhausted.`,
      steps: collectSteps(units),
    };
  }

  // ── Build a container (init + fill) ────────────────────────────────────────
  if (head.role === 'build' || (head.role === 'setup' && units.length > 1)) {
    const subj = subject(head.varName);
    const noun = head.varName ? containerNoun(head.varName) : null;
    const fillLoop = units.find((u) => u.role === 'loop');
    // A loop that ranges over the container it fills is initialising each slot,
    // not scanning some other collection — phrase it that way ("set every slot").
    const selfFill =
      !!fillLoop &&
      !!head.varName &&
      new RegExp(`\\b${escapeRegExp(head.varName)}\\b`).test(fillLoop.expr ?? '');
    const fillPhrase = fillLoop
      ? selfFill
        ? 'set every slot to its starting value'
        : `populate it by scanning ${fillSource(fillLoop.expr)}`
      : '';
    const title = `${fillLoop ? 'Build' : 'Set up'} ${subj}`;
    const steps: string[] = [`Create ${subj}`];
    if (fillLoop)
      steps.push(
        selfFill
          ? 'Set every slot to its start value'
          : `Fill it from ${fillSource(fillLoop.expr)}`,
      );
    for (const u of units.slice(1)) {
      if (u === fillLoop) continue;
      if (u.role === 'update' || u.role === 'setup') {
        const s = miniStep(u.head.text);
        if (s) steps.push(s);
      }
    }
    return {
      kind: 'build',
      title: noun ? title : `Set up ${subj}`,
      summary: fillLoop
        ? `Create ${subj}, then ${fillPhrase}.`
        : `Set up ${subj} for the algorithm.`,
      steps: dedupe(steps).slice(0, 4),
    };
  }

  // ── Plain loop ─────────────────────────────────────────────────────────────
  if (head.role === 'loop') {
    const nested = units.some((u) => u.body.some((b) => /^(for|while)\b/.test(b.text)));
    const target =
      head.loopKind === 'range' && head.expr
        ? head.expr.replace(/^.*\b(?:range|in)\s+/, '').trim()
        : null;
    return {
      kind: 'loop',
      title: target ? `Scan ${subject(firstIdentIn(target))}` : 'Main loop',
      summary: nested
        ? `Loop over ${target ? `\`${target}\`` : 'the input'} with an inner pass for each item.`
        : `Walk through ${target ? `\`${target}\`` : 'the input'}, updating state on each pass.`,
      steps: collectSteps(units),
    };
  }

  // ── Return ────────────────────────────────────────────────────────────────
  if (head.role === 'return') {
    return {
      kind: 'return',
      title: 'Return the answer',
      summary: head.expr
        ? `Hand \`${head.expr}\` back to the caller.`
        : 'Return from the function.',
      steps: [],
    };
  }

  // ── Branch (non-guard) ─────────────────────────────────────────────────────
  if (head.role === 'branch') {
    return {
      kind: 'branch',
      title: head.expr ? `Branch on \`${head.expr}\`` : 'Branch',
      summary: head.expr
        ? `Choose a path depending on whether \`${head.expr}\`.`
        : 'Take one of several paths.',
      steps: collectSteps(units),
    };
  }

  // ── Setup / update fallback ────────────────────────────────────────────────
  const subj = subject(head.varName);
  return {
    kind: head.role === 'setup' ? 'setup' : 'update',
    title: head.varName ? `Set ${subj}` : 'Update state',
    summary: miniStep(head.head.text) ?? 'Run this step of the algorithm.',
    steps: dedupe(units.map((u) => miniStep(u.head.text)).filter((s): s is string => !!s)).slice(
      0,
      4,
    ),
  };
}

/** First identifier mentioned in an expression (for "drain the queue" phrasing). */
function firstIdentIn(expr: string | null): string | null {
  if (!expr) return null;
  const m = expr.match(/[A-Za-z_]\w*/);
  return m ? m[0] : null;
}

/** A terse imperative step derived from a single statement. */
function miniStep(text: string): string | null {
  const t = cleanExpr(text);
  if (!t) return null;
  let m = t.match(/^([A-Za-z_][\w[\].]*)\s*=\s*append\(\s*\1\s*,\s*(.+)\)$/);
  if (m) return `Append \`${trunc(m[2]!)}\` to \`${m[1]}\``;
  m = t.match(/^([A-Za-z_][\w[\].]*)\s*\+=\s*(.+)$/);
  if (m) return `Add \`${trunc(m[2]!)}\` to \`${m[1]}\``;
  m = t.match(/^([A-Za-z_][\w[\].]*)\s*(?::?=)(?![=>])\s*(.+)$/);
  if (m) return `Set \`${m[1]}\` to \`${trunc(m[2]!)}\``;
  m = t.match(/^return\b\s*(.*)$/);
  if (m) return m[1] ? `Return \`${trunc(m[1])}\`` : 'Return';
  if (/^[A-Za-z_][\w.]*\(.*\)$/.test(t)) return `Call \`${trunc(t)}\``;
  return null;
}

function collectSteps(units: Unit[]): string[] {
  const out: string[] = [];
  for (const u of units) {
    for (const l of [u.head, ...u.body]) {
      const s = miniStep(l.text);
      if (s) out.push(s);
      if (out.length >= 4) return dedupe(out).slice(0, 4);
    }
  }
  return dedupe(out).slice(0, 4);
}

function trunc(s: string, max = 28): string {
  const t = s.trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function dedupe(list: string[]): string[] {
  const seen = new Set<string>();
  return list.filter((s) => (seen.has(s) ? false : (seen.add(s), true)));
}

/**
 * Partition `source` into logical, contiguous sections. Returns `[]` for blank
 * or comment-only input. The sections tile the source: `sections[0].startLine`
 * is 0 and `sections[n-1].endLine` is the last line index.
 */
export function sectionize(source: string): CodeSection[] {
  const rawLines = source.split('\n');
  const metas: LineMeta[] = rawLines.map((raw, index) => ({
    index,
    text: raw.trim(),
    indent: indentOf(raw),
    blank: raw.trim() === '',
  }));
  const nonBlank = metas.filter((m) => !m.blank);
  if (nonBlank.length === 0) return [];

  const minIndent = Math.min(...nonBlank.map((m) => m.indent));
  const first = nonBlank[0]!;
  const wrapped =
    first.indent === minIndent &&
    opensBlock(first.text) &&
    nonBlank.some((m) => m.indent > minIndent);

  const deeper = nonBlank.filter((m) => m.indent > minIndent).map((m) => m.indent);
  let baseIndent = wrapped && deeper.length ? Math.min(...deeper) : minIndent;
  let scanStart = wrapped ? nonBlank.find((m) => m.indent === baseIndent)!.index : first.index;
  // The declaration the signature section names: the function itself, not a
  // class around it.
  let signatureHead = first;
  // A class wrapping a single method (Java `class Solution`, a Python class):
  // descend to the method's body, or the whole method reads as one signature.
  while (wrapped) {
    const level = baseIndent;
    const heads = nonBlank.filter(
      (m) =>
        m.index >= scanStart &&
        m.indent <= level &&
        !isContinuation(m.text) &&
        !isPureCloser(m.text) &&
        !isCommentLine(m.text),
    );
    const only = heads.length === 1 ? heads[0]! : null;
    const inner = only
      ? nonBlank.filter((m) => m.index > only.index && m.indent > level).map((m) => m.indent)
      : [];
    if (!only || !opensBlock(only.text) || isControlHead(only.text) || inner.length === 0) break;
    signatureHead = only;
    baseIndent = Math.min(...inner);
    scanStart = nonBlank.find((m) => m.index > only.index && m.indent === baseIndent)!.index;
  }

  // ── Split the body into statement units ────────────────────────────────────
  const units: Unit[] = [];
  let current: Unit | null = null;
  for (let i = scanStart; i < metas.length; i++) {
    const m = metas[i]!;
    if (m.blank) {
      if (current) current.body.push(m); // keep blanks attached (dropped from body scan below)
      continue;
    }
    const startsUnit = m.indent <= baseIndent && !isContinuation(m.text) && !isPureCloser(m.text);
    if (startsUnit) {
      const { role, varName, expr, loopKind } = classifyHead(m.text);
      current = { head: m, body: [], role, varName, expr, loopKind };
      units.push(current);
    } else if (current) {
      if (!m.blank) current.body.push(m);
    }
  }
  // Body scan should only carry nonblank lines for detection.
  for (const u of units) u.body = u.body.filter((l) => !l.blank);

  if (units.length === 0) {
    const only = describe([
      {
        head: first,
        body: nonBlank.slice(1),
        role: 'block',
        varName: null,
        expr: null,
        loopKind: null,
      },
    ]);
    return [{ startLine: 0, endLine: metas.length - 1, ...only }];
  }

  // ── Merge related units into sections ──────────────────────────────────────
  const groups: Unit[][] = [];
  for (const u of units) {
    const prev = groups[groups.length - 1];
    if (prev && shouldMerge(prev, u)) prev.push(u);
    else groups.push([u]);
  }

  // ── Materialise sections, then normalise to tile every line ────────────────
  const sections: CodeSection[] = [];
  const hasSignature = wrapped;
  if (hasSignature) {
    const sig = describe([
      {
        head: signatureHead,
        body: [],
        role: 'signature',
        varName: null,
        expr: null,
        loopKind: null,
      },
    ]);
    sections.push({ startLine: 0, endLine: scanStart - 1, ...sig });
  }
  for (const g of groups) {
    const start = g[0]!.head.index;
    const lastUnit = g[g.length - 1]!;
    const end = Math.max(lastUnit.head.index, ...lastUnit.body.map((b) => b.index));
    sections.push({ startLine: start, endLine: end, ...describe(g) });
  }

  // Tile: first section starts at 0; each starts right after the previous;
  // last absorbs any trailing closer lines.
  for (let i = 0; i < sections.length; i++) {
    sections[i]!.startLine = i === 0 ? 0 : sections[i - 1]!.endLine + 1;
  }
  sections[sections.length - 1]!.endLine = metas.length - 1;
  return sections.filter((s) => s.endLine >= s.startLine);
}

/** Merge rule: an init keeps its fill loop and trailing writes to the same var. */
function shouldMerge(group: Unit[], next: Unit): boolean {
  const anchor = group[0]!;
  if (anchor.role !== 'setup' && anchor.role !== 'build') return false;
  if (!anchor.varName) return false;
  // A loop that populates the anchor's container.
  if (next.role === 'loop' && writesVar(anchor.varName, [next.head, ...next.body])) return true;
  // A follow-up simple write/seed to the same container ( dist[start] = 0 ).
  if ((next.role === 'update' || next.role === 'setup') && next.body.length === 0) {
    if (declaredVar(next.head.text) === anchor.varName) return true;
    if (writesVar(anchor.varName, [next.head])) return true;
  }
  return false;
}
