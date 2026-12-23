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
import { sectionize } from '@linearbits/typealong/typeAlongSections';
import { CONCEPTS, matchConcepts } from './concepts';
import { shapeString } from './fingerprint';
import { kindLabelForLines } from './pairLineKind';
import {
  findRuns,
  lineSimilarity,
  mergeRuns,
  realign,
  similarityMatrix,
  type PairLine,
  type PairSide,
} from './pairRuns';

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
/** Long lines must not drown out the short ones that carry the algorithm. */
const MAX_LINE_WEIGHT = 30;
/** An `idea` link counts for this share of its code in the score. */
const IDEA_CREDIT = 0.4;
/** Longer lines than any real solution has; past it, skip `sectionize`. */
const MAX_SECTIONIZE_LINE = 400;

const CONCEPT_LABEL = new Map(CONCEPTS.map((concept) => [concept.id, concept.label]));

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

function readSide(side: CodeSide): PairSide {
  const text = side.text.replace(/\r/g, '');
  const raw = text.split('\n');
  const prose = proseLines(raw, side.lang);
  const scaffold = nodeTypeLines(raw);
  const lines: PairLine[] = [];
  raw.forEach((source, at) => {
    if (!source.trim() || prose.has(at) || scaffold.has(at) || isBoilerplate(source)) return;
    const key = shapeString(source, side.lang);
    const tokens = key ? key.split(' ') : [];
    if (tokens.length < MIN_LINE_TOKENS) return;
    const bigrams = bigramsOf(tokens);
    lines.push({
      at,
      key,
      tokens: tokens.length,
      weight: Math.min(tokens.length, MAX_LINE_WEIGHT),
      bigrams,
      bigramTotal: tokens.length + 1,
      raw: source,
    });
  });
  let sections: PairSide['sections'] = [];
  // Section kinds only name parts, and `sectionize` slows badly on a line of
  // hundreds of spaces, so such a file is labelled from its line heads alone.
  if (raw.every((line) => line.length <= MAX_SECTIONIZE_LINE)) {
    try {
      sections = sectionize(text);
    } catch {
      // Labels are a nicety; an unparseable file still links by shape.
    }
  }
  const kinds: PairSide['kinds'] = Array.from({ length: raw.length });
  for (const section of sections) {
    for (let i = section.startLine; i <= section.endLine && i < kinds.length; i++) {
      kinds[i] = section.kind;
    }
  }
  return { raw, lines, kinds, sections };
}

function spanText(side: PairSide, span: LineSpan): string {
  return side.raw.slice(span.start, span.end + 1).join('\n');
}

function sharedConcept(a: string, b: string): string | undefined {
  const right = new Set(matchConcepts(b));
  return matchConcepts(a).find((id) => right.has(id));
}

function kindLabel(side: PairSide, span: LineSpan): string {
  return kindLabelForLines(side.lines, side.kinds, span);
}

function label(
  a: PairSide,
  b: PairSide,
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
  a: PairSide,
  b: PairSide,
  takenA: Set<number>,
  takenB: Set<number>,
  covered: Set<string>,
): { link: Omit<CodeLink, 'id'>; credit: number }[] {
  const out: { link: Omit<CodeLink, 'id'>; credit: number }[] = [];
  const linesA = new Map(a.lines.map((line) => [line.at, line]));
  const linesB = new Map(b.lines.map((line) => [line.at, line]));
  const free = (taken: Set<number>, span: LineSpan) => {
    for (let i = span.start; i <= span.end; i++) if (taken.has(i)) return false;
    return true;
  };
  const take = (taken: Set<number>, span: LineSpan) => {
    for (let i = span.start; i <= span.end; i++) taken.add(i);
  };
  const candidates = (
    side: PairSide,
    taken: Set<number>,
  ): { span: LineSpan; concepts: string[] }[] => {
    const items: { span: LineSpan; concepts: string[] }[] = [];
    for (const line of side.lines) {
      if (taken.has(line.at)) continue;
      const concepts = matchConcepts(line.raw.trim());
      if (concepts.length) items.push({ span: { start: line.at, end: line.at }, concepts });
    }
    for (const section of side.sections) {
      const span = { start: section.startLine, end: section.endLine };
      if (!free(taken, span)) continue;
      const concepts = matchConcepts(spanText(side, span));
      if (concepts.length) items.push({ span, concepts });
    }
    return items;
  };
  const left = candidates(a, takenA);
  const right = candidates(b, takenB);
  if (!left.length || !right.length) return out;
  for (const concept of CONCEPT_LABEL.keys()) {
    if (covered.has(concept)) continue;
    const l = left.find((c) => c.concepts.includes(concept) && free(takenA, c.span));
    if (!l) continue;
    const r = right.find((c) => c.concepts.includes(concept) && free(takenB, c.span));
    if (!r) continue;
    take(takenA, l.span);
    take(takenB, r.span);
    covered.add(concept);
    const single = l.span.start === l.span.end && r.span.start === r.span.end;
    const lineA = single ? linesA.get(l.span.start) : undefined;
    const lineB = single ? linesB.get(r.span.start) : undefined;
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

function weightIn(side: PairSide, span: LineSpan): number {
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
    const pairedA = new Set<number>();
    const pairedB = new Set<number>();
    for (const [li, ri] of pairs) {
      pairedA.add(li);
      pairedB.add(ri);
      matchedA.add(li);
      matchedB.add(ri);
    }
    const unpaired = (side: PairSide, span: LineSpan, paired: Set<number>) =>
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
  const coverage = (side: PairSide, matchedLines: Set<number>): SideCoverage => ({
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
