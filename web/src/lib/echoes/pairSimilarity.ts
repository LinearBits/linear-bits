/**
 * Pairwise code similarity — which parts of two solutions do the same thing.
 *
 * The corpus index ({@link ./cluster}) answers "where else does this block
 * appear"; this answers "which lines of A line up with which lines of B" for the
 * two solutions a learner reads side by side. It needs nothing but the two
 * source texts, so it works wherever both solutions are visible — including the
 * public bundle, which ships the corpus index empty.
 *
 * Lines compare by their rename-invariant shape ({@link shapeString}), so
 * `lo, hi := 0, len(nums)-1` and `l, r := 0, len(arr)-1` are the same line. A
 * greedy longest-run search links contiguous runs anywhere in either file (so a
 * helper defined first in one and last in the other still links), near-adjacent
 * runs merge into one block with a few differing lines, and a concept pass links
 * code that names the same idea in different spellings (two ways to write a
 * binary-search midpoint). Pure and framework-free.
 */
import { isHashCommentLang } from '@linearbits/typealong/typeAlongComments';
import { sectionize, type SectionKind } from '@linearbits/typealong/typeAlongSections';
import { CONCEPTS, matchConcepts } from './concepts';
import { shapeString } from './fingerprint';

/** `same`: identical shape · `close`: near-identical shape · `idea`: same concept, different code. */
export type LinkStrength = 'same' | 'close' | 'idea';

/** 0-based inclusive line range into `text.split('\n')`. */
interface LineSpan {
  start: number;
  end: number;
}

export interface CodeLink {
  id: string;
  left: LineSpan;
  right: LineSpan;
  strength: LinkStrength;
  /** Human label: the shared concept, else the kinds of block it covers. */
  label: string;
  concept?: string;
  /** Matched `[left, right]` line pairs; empty for an `idea` link. */
  pairs: ReadonlyArray<readonly [number, number]>;
  /** Comparable lines inside each span that matched nothing — the edit in a `close` block. */
  gaps: Readonly<{ left: readonly number[]; right: readonly number[] }>;
}

interface SideCoverage {
  /** Lines with enough code to compare (no blanks, comments, braces, imports). */
  lines: number;
  /** How many of those sit inside a link. */
  linked: number;
}

export interface CodeSimilarity {
  /** 0…1, token-weighted share of both solutions that lines up. */
  score: number;
  links: CodeLink[];
  left: SideCoverage;
  right: SideCoverage;
}

export interface CodeSide {
  text: string;
  lang?: string | undefined;
}

/** A line under this many shape tokens (`}`, `else:`, `return`) never anchors a link. */
const MIN_LINE_TOKENS = 3;
/** A link made of one line must be this substantial on its own. */
const MIN_SINGLE_LINE_TOKENS = 6;
/** A multi-line run must carry this much code, summed over both sides. */
const MIN_RUN_WEIGHT = 16;
/** Token-bigram Dice similarity at which two different lines still count as close. */
const CLOSE_SIMILARITY = 0.7;
/** Long lines must not drown out the short ones that carry the algorithm. */
const MAX_LINE_WEIGHT = 30;
/** An `idea` link counts for this share of its code in the score. */
const IDEA_CREDIT = 0.4;
/** Longer lines than any real solution has; past it, skip `sectionize`. */
const MAX_SECTIONIZE_LINE = 400;

const CONCEPT_LABEL = new Map(CONCEPTS.map((concept) => [concept.id, concept.label]));

const KIND_LABEL: Readonly<Record<SectionKind, string>> = {
  signature: 'Signature',
  guard: 'Edge-case guard',
  setup: 'Setup',
  build: 'Build',
  loop: 'Loop',
  traverse: 'Traversal',
  branch: 'Branch',
  return: 'Return',
  update: 'Update',
  block: 'Block',
};

interface Line {
  /** Index into `text.split('\n')`. */
  at: number;
  key: string;
  tokens: number;
  weight: number;
  bigrams: Map<string, number>;
  raw: string;
}

interface Side {
  raw: string[];
  lines: Line[];
  kinds: (SectionKind | undefined)[];
  sections: { startLine: number; endLine: number; kind: SectionKind }[];
}

function isBoilerplate(line: string): boolean {
  return /^\s*(import\b|package\b|from\s+\S+\s+import\b|using\b|#include\b|(public\s+|private\s+|final\s+|static\s+|abstract\s+)*class\s+\w+)/.test(
    line,
  );
}

function bigramsOf(tokens: readonly string[]): Map<string, number> {
  const out = new Map<string, number>();
  const padded = ['^', ...tokens, '$'];
  for (let i = 1; i < padded.length; i++) {
    const gram = `${padded[i - 1]}\u0001${padded[i]}`;
    out.set(gram, (out.get(gram) ?? 0) + 1);
  }
  return out;
}

/**
 * Lines that are prose, not code: inside a `/* … *\/` block (Javadoc rows
 * start with `*`) or a Python `\"\"\"` docstring. `shapeString` reads one line at
 * a time, so it cannot see that a line sits inside either.
 */
function proseLines(raw: readonly string[], lang: string | undefined): Set<number> {
  const prose = new Set<number>();
  const slashComments = !isHashCommentLang((lang ?? '').trim().toLowerCase());
  let inBlock = false;
  let inDoc: string | null = null;
  raw.forEach((line, at) => {
    const t = line.trim();
    if (inBlock) {
      prose.add(at);
      if (t.includes('*/')) inBlock = false;
      return;
    }
    if (inDoc) {
      prose.add(at);
      if (t.includes(inDoc)) inDoc = null;
      return;
    }
    if (slashComments && t.startsWith('/*')) {
      prose.add(at);
      if (!t.includes('*/', 2)) inBlock = true;
      return;
    }
    const quote = t.startsWith('"""') ? '"""' : t.startsWith("'''") ? "'''" : null;
    if (quote) {
      prose.add(at);
      if (!t.includes(quote, 3)) inDoc = quote;
    }
  });
  return prose;
}

const BRACED_NODE_TYPE =
  /^\s*(?:(?:public|private|protected|static|final)\s+)*(?:class\s+\w*Node\b[^{]*|type\s+\w*Node\s+struct\s*)\{/;
const PYTHON_NODE_TYPE = /^(\s*)class\s+\w*Node\b.*:\s*$/;

/**
 * Lines of a helper node type (`TreeNode`, `ListNode`, `Node`): fields and a
 * constructor every tree or list solution declares the same way. Scored, they
 * made any two tree problems "share" a block the learner never wrote.
 */
function nodeTypeLines(raw: readonly string[]): Set<number> {
  const scaffold = new Set<number>();
  for (let at = 0; at < raw.length; at++) {
    const line = raw[at]!;
    if (BRACED_NODE_TYPE.test(line)) {
      let depth = 0;
      for (let end = at; end < raw.length; end++) {
        scaffold.add(end);
        for (const char of raw[end]!) {
          if (char === '{') depth++;
          else if (char === '}') depth--;
        }
        if (depth <= 0) {
          at = end;
          break;
        }
      }
      continue;
    }
    const python = PYTHON_NODE_TYPE.exec(line);
    if (python) {
      const indent = python[1]!.length;
      scaffold.add(at);
      let end = at + 1;
      for (; end < raw.length; end++) {
        const next = raw[end]!;
        if (next.trim() && next.length - next.trimStart().length <= indent) break;
        scaffold.add(end);
      }
      at = end - 1;
    }
  }
  return scaffold;
}

function readSide(side: CodeSide): Side {
  const text = side.text.replace(/\r/g, '');
  const raw = text.split('\n');
  const prose = proseLines(raw, side.lang);
  const scaffold = nodeTypeLines(raw);
  const lines: Line[] = [];
  raw.forEach((source, at) => {
    if (!source.trim() || prose.has(at) || scaffold.has(at) || isBoilerplate(source)) return;
    const key = shapeString(source, side.lang);
    const tokens = key ? key.split(' ') : [];
    if (tokens.length < MIN_LINE_TOKENS) return;
    lines.push({
      at,
      key,
      tokens: tokens.length,
      weight: Math.min(tokens.length, MAX_LINE_WEIGHT),
      bigrams: bigramsOf(tokens),
      raw: source,
    });
  });
  let sections: Side['sections'] = [];
  // Section kinds only name parts, and `sectionize` slows badly on a line of
  // hundreds of spaces, so such a file is labelled from its line heads alone.
  if (raw.every((line) => line.length <= MAX_SECTIONIZE_LINE)) {
    try {
      sections = sectionize(text);
    } catch {
      // Labels are a nicety; an unparseable file still links by shape.
    }
  }
  const kinds: Side['kinds'] = new Array(raw.length).fill(undefined);
  for (const section of sections) {
    for (let i = section.startLine; i <= section.endLine && i < kinds.length; i++) {
      kinds[i] = section.kind;
    }
  }
  return { raw, lines, kinds, sections };
}

function lineSimilarity(a: Line, b: Line): number {
  if (a.key === b.key) return 1;
  if (Math.min(a.tokens, b.tokens) < 4) return 0;
  if (Math.min(a.tokens, b.tokens) / Math.max(a.tokens, b.tokens) < 0.6) return 0;
  let shared = 0;
  let total = 0;
  for (const [gram, count] of a.bigrams) {
    total += count;
    shared += Math.min(count, b.bigrams.get(gram) ?? 0);
  }
  for (const count of b.bigrams.values()) total += count;
  const dice = (2 * shared) / total;
  // Equal pair counts can hide a different order (`a + b - c` / `a - b + c`):
  // only an identical shape is a perfect match.
  return dice >= CLOSE_SIMILARITY ? Math.min(dice, 0.99) : 0;
}

interface Run {
  /** Indices into `Side.lines`, paired. */
  pairs: [number, number][];
  sims: number[];
}

/**
 * Repeatedly take the heaviest run of consecutive comparable lines that both
 * sides still have free. Order across runs is not enforced, so moved blocks
 * link too; within a run it is.
 */
function similarityMatrix(a: Side, b: Side): Float32Array {
  const m = b.lines.length;
  const sim = new Float32Array(a.lines.length * m);
  a.lines.forEach((line, i) => {
    b.lines.forEach((other, j) => {
      sim[i * m + j] = lineSimilarity(line, other);
    });
  });
  return sim;
}

function findRuns(a: Side, b: Side, sim: Float32Array): Run[] {
  const n = a.lines.length;
  const m = b.lines.length;
  if (!n || !m) return [];
  const usedA = new Uint8Array(n);
  const usedB = new Uint8Array(m);
  const runs: Run[] = [];
  let prev = new Float64Array(m + 1);
  let prevLen = new Uint16Array(m + 1);
  let cur = new Float64Array(m + 1);
  let curLen = new Uint16Array(m + 1);

  for (;;) {
    let best = 0;
    let bestI = -1;
    let bestJ = -1;
    let bestLen = 0;
    prev.fill(0);
    prevLen.fill(0);
    for (let i = 0; i < n; i++) {
      cur.fill(0);
      curLen.fill(0);
      if (!usedA[i]) {
        for (let j = 0; j < m; j++) {
          const s = usedB[j] ? 0 : sim[i * m + j]!;
          if (s === 0) continue;
          const weight = prev[j]! + s * (a.lines[i]!.weight + b.lines[j]!.weight);
          const length = prevLen[j]! + 1;
          cur[j + 1] = weight;
          curLen[j + 1] = length;
          if (length > 1 && weight >= MIN_RUN_WEIGHT && weight > best) {
            best = weight;
            bestI = i;
            bestJ = j;
            bestLen = length;
          }
        }
      }
      [prev, cur] = [cur, prev];
      [prevLen, curLen] = [curLen, prevLen];
    }
    if (bestLen === 0) break;
    const run: Run = { pairs: [], sims: [] };
    for (let k = bestLen - 1; k >= 0; k--) {
      const i = bestI - k;
      const j = bestJ - k;
      usedA[i] = 1;
      usedB[j] = 1;
      run.pairs.push([i, j]);
      run.sims.push(sim[i * m + j]!);
    }
    runs.push(run);
  }
  return [...runs, ...placeSingles(a, b, sim, runs, usedA, usedB)];
}

/**
 * Lone statements that match exactly. One line often matches several places
 * (two functions with the same signature), so lines with the fewest partners
 * go first and become anchors; each choice keeps reading order with what is
 * already linked, then sits nearest where those links predict.
 */
function placeSingles(
  a: Side,
  b: Side,
  sim: Float32Array,
  runs: readonly Run[],
  usedA: Uint8Array,
  usedB: Uint8Array,
): Run[] {
  const n = a.lines.length;
  const m = b.lines.length;
  // First and last pair of every link so far, as flat [i0, j0, i1, j1] rows.
  const bounds: number[][] = runs.map((run) => [
    ...run.pairs[0]!,
    ...run.pairs[run.pairs.length - 1]!,
  ]);
  const crossings = (i: number, j: number) => {
    let count = 0;
    for (const [i0, j0, i1, j1] of bounds) {
      if ((i < i0! && j > j1!) || (i > i1! && j < j0!)) count++;
    }
    return count;
  };
  const predict = (i: number) => {
    let distance = Infinity;
    let at = (i * m) / Math.max(1, n);
    for (const [i0, j0, i1, j1] of bounds) {
      if (Math.abs(i - i0!) < distance) [distance, at] = [Math.abs(i - i0!), j0! + (i - i0!)];
      if (Math.abs(i - i1!) < distance) [distance, at] = [Math.abs(i - i1!), j1! + (i - i1!)];
    }
    return at;
  };
  const partners = (i: number) => {
    let count = 0;
    for (let j = 0; j < m; j++) if (!usedB[j] && sim[i * m + j] === 1) count++;
    return count;
  };
  const order = a.lines
    .map((line, i) => ({ i, weight: line.weight, partners: partners(i) }))
    .filter(({ i, partners: count }) => !usedA[i] && count > 0)
    .filter(({ i }) => a.lines[i]!.tokens >= MIN_SINGLE_LINE_TOKENS)
    .sort((x, y) => x.partners - y.partners || y.weight - x.weight || x.i - y.i);

  const placed: Run[] = [];
  for (const { i } of order) {
    const expected = predict(i);
    let pick: { j: number; cross: number; drift: number } | null = null;
    for (let j = 0; j < m; j++) {
      if (usedB[j] || sim[i * m + j] !== 1) continue;
      const candidate = { j, cross: crossings(i, j), drift: Math.abs(expected - j) };
      if (
        !pick ||
        candidate.cross < pick.cross ||
        (candidate.cross === pick.cross && candidate.drift < pick.drift)
      ) {
        pick = candidate;
      }
    }
    if (!pick) continue;
    usedA[i] = 1;
    usedB[pick.j] = 1;
    placed.push({ pairs: [[i, pick.j]], sims: [1] });
    bounds.push([i, pick.j, i, pick.j]);
  }
  return placed;
}

/**
 * Join runs that sit in the same order on both sides with at most one free
 * line between them on each side — one block with a small edit reads better
 * as one link than as two.
 */
function mergeRuns(runs: Run[]): Run[] {
  const ownedA = new Set(runs.flatMap((run) => run.pairs.map(([i]) => i)));
  const ownedB = new Set(runs.flatMap((run) => run.pairs.map(([, j]) => j)));
  const freeBetween = (owned: Set<number>, from: number, to: number) => {
    for (let k = from + 1; k < to; k++) if (owned.has(k)) return false;
    return true;
  };
  const sorted = [...runs].sort((x, y) => x.pairs[0]![0] - y.pairs[0]![0]);
  const out: Run[] = [];
  for (const run of sorted) {
    const last = out[out.length - 1];
    if (last) {
      const [li, lj] = last.pairs[last.pairs.length - 1]!;
      const [ni, nj] = run.pairs[0]!;
      const gapA = ni - li;
      const gapB = nj - lj;
      if (
        gapA >= 1 &&
        gapB >= 1 &&
        gapA <= 2 &&
        gapB <= 2 &&
        freeBetween(ownedA, li, ni) &&
        freeBetween(ownedB, lj, nj)
      ) {
        last.pairs.push(...run.pairs);
        last.sims.push(...run.sims);
        continue;
      }
    }
    out.push({ pairs: [...run.pairs], sims: [...run.sims] });
  }
  return out;
}

/**
 * Re-pair a block's lines with an optimal in-order alignment. The run search
 * walks diagonals, so it will pair `if x == t` with `if x < t` and then call
 * the real `if x < t` a gap; squaring the similarity makes one exact pair
 * outweigh one near miss.
 */
function realign(run: Run, a: Side, b: Side, sim: Float32Array): Run {
  const m = b.lines.length;
  const i0 = run.pairs[0]![0];
  const i1 = run.pairs[run.pairs.length - 1]![0];
  const j0 = run.pairs[0]![1];
  const j1 = run.pairs[run.pairs.length - 1]![1];
  const rows = i1 - i0 + 1;
  const cols = j1 - j0 + 1;
  const score = new Float64Array((rows + 1) * (cols + 1));
  const at = (r: number, c: number) => r * (cols + 1) + c;
  const gain = (r: number, c: number) => {
    const s = sim[(i0 + r) * m + j0 + c]!;
    return s > 0 ? s * s * (a.lines[i0 + r]!.weight + b.lines[j0 + c]!.weight) : -1;
  };
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      const g = gain(r - 1, c - 1);
      score[at(r, c)] = Math.max(
        score[at(r - 1, c)]!,
        score[at(r, c - 1)]!,
        g >= 0 ? score[at(r - 1, c - 1)]! + g : -1,
      );
    }
  }
  const pairs: [number, number][] = [];
  const sims: number[] = [];
  let r = rows;
  let c = cols;
  while (r > 0 && c > 0) {
    const here = score[at(r, c)]!;
    if (here === score[at(r - 1, c)]) r--;
    else if (here === score[at(r, c - 1)]) c--;
    else {
      pairs.unshift([i0 + r - 1, j0 + c - 1]);
      sims.unshift(sim[(i0 + r - 1) * m + j0 + c - 1]!);
      r--;
      c--;
    }
  }
  return pairs.length ? { pairs, sims } : run;
}

function spanText(side: Side, span: LineSpan): string {
  return side.raw.slice(span.start, span.end + 1).join('\n');
}

function sharedConcept(a: string, b: string): string | undefined {
  const right = new Set(matchConcepts(b));
  return matchConcepts(a).find((id) => right.has(id));
}

/**
 * What one line is, from its own head. Sections are too coarse for a short
 * span — a loop header sitting under a function's opening section would read
 * as "Signature" — so the section kind is only the fallback.
 */
function lineKind(raw: string): SectionKind | undefined {
  const t = raw.trim();
  if (/^(for|while|do|loop)\b/.test(t)) return 'loop';
  if (/^(}\s*)?(if|else|elif|switch|case|default|match)\b/.test(t)) return 'branch';
  if (/^return\b/.test(t)) return 'return';
  if (/^(func|def|fn|fun)\b/.test(t)) return 'signature';
  return isMethodHead(t) ? 'signature' : undefined;
}

/** Statements that read like `Word name(args)` but call, not declare. */
const STATEMENT_HEAD =
  /^(raise|throw|go|defer|await|yield|new|delete|del|assert|print|echo|else|case|import|using|package)\b/;

/**
 * A Java/C-style method head: `[modifiers] Type name(params) [throws X] {`.
 * Checked piecewise rather than with one regex — a single pattern with
 * overlapping whitespace classes backtracks badly on long runs of spaces.
 */
function isMethodHead(t: string): boolean {
  if (!t.endsWith('{') || STATEMENT_HEAD.test(t)) return false;
  const paren = t.indexOf('(');
  if (paren < 0) return false;
  const head = t.slice(0, paren).trim();
  if (!/^[\w<>[\],.? ]+$/.test(head)) return false;
  const words = head.split(/\s+/);
  return words.length >= 2 && /^\w+$/.test(words[words.length - 1]!);
}

/** Which kinds name a part first: the algorithm before its scaffolding. */
const KIND_PRIORITY: readonly SectionKind[] = [
  'loop',
  'traverse',
  'branch',
  'build',
  'update',
  'guard',
  'setup',
  'return',
  'signature',
];

function kindLabel(side: Side, span: LineSpan): string {
  const lines = side.lines.filter((line) => line.at >= span.start && line.at <= span.end);
  const heads = new Set(lines.flatMap((line) => lineKind(line.raw) ?? []));
  if (heads.has('signature') && heads.has('return')) return 'Whole function';
  // Lines without a telling head borrow their section's kind, but only when no
  // line in the part has one — a loop's body should not add "+ setup".
  const kinds = heads.size
    ? heads
    : new Set(
        lines.flatMap((line) => {
          const kind = side.kinds[line.at];
          return kind && kind !== 'block' && kind !== 'signature' ? [kind] : [];
        }),
      );
  if (!kinds.size) return span.start === span.end ? 'Statement' : 'Block';
  const [first, second] = KIND_PRIORITY.filter((kind) => kinds.has(kind));
  const named = KIND_LABEL[first!];
  return second ? `${named} + ${KIND_LABEL[second].toLowerCase()}` : named;
}

function label(
  a: Side,
  b: Side,
  left: LineSpan,
  right: LineSpan,
): Pick<CodeLink, 'label' | 'concept'> {
  const concept = sharedConcept(spanText(a, left), spanText(b, right));
  const kind = kindLabel(a, left);
  // A whole shared function says more than any one move inside it.
  if (concept && kind !== 'Whole function') {
    return { label: CONCEPT_LABEL.get(concept) ?? concept, concept };
  }
  return concept ? { label: kind, concept } : { label: kind };
}

/**
 * Same idea, different code: statement lines that name one concept on both
 * sides, then whole sections that do — but only where neither side already
 * linked any of those lines, so bands never overlap. A statement too short to
 * anchor a link by shape alone (`lo = mid + 1`) can still be literally the
 * same line; that is said as such, not as "same idea".
 */
function ideaLinks(
  a: Side,
  b: Side,
  takenA: Set<number>,
  takenB: Set<number>,
  covered: Set<string>,
): { link: Omit<CodeLink, 'id'>; credit: number }[] {
  const out: { link: Omit<CodeLink, 'id'>; credit: number }[] = [];
  const lineAt = (side: Side, at: number) => side.lines.find((line) => line.at === at);
  const free = (taken: Set<number>, span: LineSpan) => {
    for (let i = span.start; i <= span.end; i++) if (taken.has(i)) return false;
    return true;
  };
  const take = (taken: Set<number>, span: LineSpan) => {
    for (let i = span.start; i <= span.end; i++) taken.add(i);
  };
  const candidates = (side: Side): { span: LineSpan; concepts: string[] }[] => [
    ...side.lines.map((line) => ({
      span: { start: line.at, end: line.at },
      concepts: matchConcepts(line.raw.trim()),
    })),
    ...side.sections.map((section) => ({
      span: { start: section.startLine, end: section.endLine },
      concepts: matchConcepts(spanText(side, { start: section.startLine, end: section.endLine })),
    })),
  ];
  const left = candidates(a);
  const right = candidates(b);
  for (const concept of CONCEPTS.map((entry) => entry.id)) {
    if (covered.has(concept)) continue;
    const l = left.find((c) => c.concepts.includes(concept) && free(takenA, c.span));
    const r = right.find((c) => c.concepts.includes(concept) && free(takenB, c.span));
    if (!l || !r) continue;
    take(takenA, l.span);
    take(takenB, r.span);
    covered.add(concept);
    const single = l.span.start === l.span.end && r.span.start === r.span.end;
    const lineA = single ? lineAt(a, l.span.start) : undefined;
    const lineB = single ? lineAt(b, r.span.start) : undefined;
    const shape = lineA && lineB ? lineSimilarity(lineA, lineB) : 0;
    out.push({
      link: {
        left: l.span,
        right: r.span,
        strength: shape === 1 ? 'same' : shape > 0 ? 'close' : 'idea',
        label: CONCEPT_LABEL.get(concept) ?? concept,
        concept,
        pairs: shape > 0 ? [[l.span.start, r.span.start]] : [],
        gaps: { left: [], right: [] },
      },
      credit:
        shape > 0
          ? shape * (lineA!.weight + lineB!.weight)
          : IDEA_CREDIT * (weightIn(a, l.span) + weightIn(b, r.span)),
    });
  }
  return out;
}

function weightIn(side: Side, span: LineSpan): number {
  return side.lines
    .filter((line) => line.at >= span.start && line.at <= span.end)
    .reduce((sum, line) => sum + line.weight, 0);
}

/** Link the parts of two solutions that do the same thing, and score the overlap. */
export function compareCode(leftSide: CodeSide, rightSide: CodeSide): CodeSimilarity {
  const a = readSide(leftSide);
  const b = readSide(rightSide);
  const sim = similarityMatrix(a, b);
  const runs = mergeRuns(findRuns(a, b, sim)).map((run) => realign(run, a, b, sim));

  // `taken` is every line under a band (no two bands overlap); `matched` is
  // only the lines that actually found a partner, for the coverage counts.
  const takenA = new Set<number>();
  const takenB = new Set<number>();
  const matchedA = new Set<number>();
  const matchedB = new Set<number>();
  const covered = new Set<string>();
  let matched = 0;
  const drafts: Omit<CodeLink, 'id'>[] = runs.map((run) => {
    const pairs = run.pairs.map(([i, j]) => [a.lines[i]!.at, b.lines[j]!.at] as const);
    const left = { start: pairs[0]![0], end: pairs[pairs.length - 1]![0] };
    const right = { start: pairs[0]![1], end: pairs[pairs.length - 1]![1] };
    for (let i = left.start; i <= left.end; i++) takenA.add(i);
    for (let j = right.start; j <= right.end; j++) takenB.add(j);
    run.pairs.forEach(([i, j], k) => {
      matched += run.sims[k]! * (a.lines[i]!.weight + b.lines[j]!.weight);
    });
    // A merged run can hold a comparable line on either side that matched
    // nothing — the "small edit" inside an otherwise shared block.
    const pairedA = new Set(pairs.map(([i]) => i));
    const pairedB = new Set(pairs.map(([, j]) => j));
    pairedA.forEach((line) => matchedA.add(line));
    pairedB.forEach((line) => matchedB.add(line));
    const unpaired = (side: Side, span: LineSpan, paired: Set<number>) =>
      side.lines
        .filter((line) => line.at > span.start && line.at < span.end && !paired.has(line.at))
        .map((line) => line.at);
    const gaps = { left: unpaired(a, left, pairedA), right: unpaired(b, right, pairedB) };
    const differs = run.sims.some((s) => s < 1) || gaps.left.length > 0 || gaps.right.length > 0;
    const named = label(a, b, left, right);
    if (named.concept) covered.add(named.concept);
    return { left, right, strength: differs ? 'close' : 'same', ...named, pairs, gaps };
  });

  for (const { link, credit } of ideaLinks(a, b, takenA, takenB, covered)) {
    matched += credit;
    for (let i = link.left.start; i <= link.left.end; i++) matchedA.add(i);
    for (let j = link.right.start; j <= link.right.end; j++) matchedB.add(j);
    drafts.push(link);
  }

  const links = drafts
    .sort((x, y) => x.left.start - y.left.start || x.right.start - y.right.start)
    .map((link, index) => ({ ...link, id: `link-${index + 1}` }));

  const total =
    a.lines.reduce((sum, line) => sum + line.weight, 0) +
    b.lines.reduce((sum, line) => sum + line.weight, 0);
  const coverage = (side: Side, matchedLines: Set<number>): SideCoverage => ({
    lines: side.lines.length,
    linked: side.lines.filter((line) => matchedLines.has(line.at)).length,
  });

  return {
    score: total ? Math.min(1, matched / total) : 0,
    links,
    left: coverage(a, matchedA),
    right: coverage(b, matchedB),
  };
}

/** Which link, if any, owns a line on one side. */
export function linkAtLine(
  links: readonly CodeLink[],
  side: 'left' | 'right',
  line: number,
): CodeLink | undefined {
  return links.find((link) => line >= link[side].start && line <= link[side].end);
}

/** One word for how alike two solutions are. */
/**
 * The lowest share the split calls "Shared moves". The Similar generator names
 * a neighbour "Shared code shape" at this bar, so the rail and the split agree.
 */
export const SHARED_MOVES_SCORE = 0.15;

export function similarityVerdict(score: number): string {
  // Two different problems rarely share more than their skeleton, so the
  // bands sit low: a BFS and another BFS on a different graph land near 20%.
  if (score >= 0.6) return 'Near twins';
  if (score >= 0.35) return 'Close cousins';
  if (score >= SHARED_MOVES_SCORE) return 'Shared moves';
  if (score > 0) return 'Distant kin';
  return 'Built differently';
}
