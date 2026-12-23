import type { SectionKind } from '@linearbits/typealong/typeAlongSections';

/** A link made of one line must be this substantial on its own. */
const MIN_SINGLE_LINE_TOKENS = 6;
/** A multi-line run must carry this much code, summed over both sides. */
const MIN_RUN_WEIGHT = 16;
/** Token-bigram Dice similarity at which two different lines still count as close. */
const CLOSE_SIMILARITY = 0.7;

export interface PairLine {
  /** Index into `text.split('\n')`. */
  at: number;
  key: string;
  tokens: number;
  weight: number;
  bigrams: Map<string, number>;
  bigramTotal: number;
  raw: string;
}

export interface PairSide {
  raw: string[];
  lines: PairLine[];
  kinds: (SectionKind | undefined)[];
  sections: { startLine: number; endLine: number; kind: SectionKind }[];
}

export interface PairRun {
  /** Indices into `PairSide.lines`, paired. */
  pairs: [number, number][];
  sims: number[];
}

export function lineSimilarity(a: PairLine, b: PairLine): number {
  if (a.key === b.key) return 1;
  const minTokens = Math.min(a.tokens, b.tokens);
  if (minTokens < 4) return 0;
  const maxTokens = Math.max(a.tokens, b.tokens);
  if (minTokens / maxTokens < 0.6) return 0;
  const total = a.bigramTotal + b.bigramTotal;
  const [small, large] =
    a.bigrams.size <= b.bigrams.size ? [a.bigrams, b.bigrams] : [b.bigrams, a.bigrams];
  const minShared = (CLOSE_SIMILARITY * total) / 2;
  let shared = 0;
  let remaining = a.bigrams.size <= b.bigrams.size ? a.bigramTotal : b.bigramTotal;
  for (const [gram, count] of small) {
    const other = large.get(gram);
    if (other !== undefined) shared += count < other ? count : other;
    remaining -= count;
    // Upper bound cannot cross CLOSE_SIMILARITY even if every remaining gram matches.
    if (shared + remaining < minShared) return 0;
  }
  const dice = (2 * shared) / total;
  // Equal pair counts can hide a different order (`a + b - c` / `a - b + c`):
  // only an identical shape is a perfect match.
  return dice >= CLOSE_SIMILARITY ? Math.min(dice, 0.99) : 0;
}

/**
 * Repeatedly take the heaviest run of consecutive comparable lines that both
 * sides still have free. Order across runs is not enforced, so moved blocks
 * link too; within a run it is.
 */
export function similarityMatrix(a: PairSide, b: PairSide): Float32Array {
  const m = b.lines.length;
  const sim = new Float32Array(a.lines.length * m);
  a.lines.forEach((line, i) => {
    b.lines.forEach((other, j) => {
      sim[i * m + j] = lineSimilarity(line, other);
    });
  });
  return sim;
}

export function findRuns(a: PairSide, b: PairSide, sim: Float32Array): PairRun[] {
  const n = a.lines.length;
  const m = b.lines.length;
  if (!n || !m) return [];
  const usedA = new Uint8Array(n);
  const usedB = new Uint8Array(m);
  const runs: PairRun[] = [];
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
    const run: PairRun = { pairs: [], sims: [] };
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
  a: PairSide,
  b: PairSide,
  sim: Float32Array,
  runs: readonly PairRun[],
  usedA: Uint8Array,
  usedB: Uint8Array,
): PairRun[] {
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

  const placed: PairRun[] = [];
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
export function mergeRuns(runs: PairRun[]): PairRun[] {
  const ownedA = new Set(runs.flatMap((run) => run.pairs.map(([i]) => i)));
  const ownedB = new Set(runs.flatMap((run) => run.pairs.map(([, j]) => j)));
  const freeBetween = (owned: Set<number>, from: number, to: number) => {
    for (let k = from + 1; k < to; k++) if (owned.has(k)) return false;
    return true;
  };
  const sorted = [...runs].sort((x, y) => x.pairs[0]![0] - y.pairs[0]![0]);
  const out: PairRun[] = [];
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
export function realign(run: PairRun, a: PairSide, b: PairSide, sim: Float32Array): PairRun {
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
      pairs.push([i0 + r - 1, j0 + c - 1]);
      sims.push(sim[(i0 + r - 1) * m + j0 + c - 1]!);
      r--;
      c--;
    }
  }
  pairs.reverse();
  sims.reverse();
  return pairs.length ? { pairs, sims } : run;
}
