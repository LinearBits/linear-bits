/**
 * Stages A & B of depth-room Build step translation:
 * - Stage A: Go step statements → Go reference units.
 * - Stage B: Go reference ↔ target reference monotone group alignment & rename learning.
 */
import { formatStepCode } from '@/surfaces/learning/learn/memory-room/study/formatStepCode';
import {
  ancestors,
  bagOf,
  canonicalTokens,
  functionName,
  similarity,
  total,
  type Source,
} from './depthRoomLanguageStepsParse.mts';

// ---------------------------------------------------------------------------
// Stage B: Go reference ↔ target reference, monotone group alignment.
// ---------------------------------------------------------------------------

const GROUPS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, 2],
  [2, 1],
  [1, 3],
  [3, 1],
  [2, 2],
];
const MATCH_FLOOR = 0.3;

type Alignment = Map<number, { target: number[]; score: number }>;

type AlignedPair = [number[], number[], number];

/** Monotone group alignment of two unit sequences (indexes into their sources). */
function alignSequence(
  go: Source,
  target: Source,
  left: readonly number[],
  right: readonly number[],
  renames: ReadonlyMap<string, string>,
): AlignedPair[] {
  const leftTokens = left.map((index) => canonicalTokens(go.units[index]!.text, 'go'));
  const rightTokens = right.map((index) =>
    canonicalTokens(target.units[index]!.text, target.language),
  );
  const n = left.length;
  const m = right.length;
  const score: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const move: ([number, number] | null)[][] = Array.from({ length: n + 1 }, () =>
    new Array<[number, number] | null>(m + 1).fill(null),
  );
  const simCache = new Map<string, number>();
  const groupSim = (i: number, a: number, j: number, b: number) => {
    const key = `${i},${a},${j},${b}`;
    const cached = simCache.get(key);
    if (cached != null) return cached;
    const value = similarity(
      bagOf(leftTokens.slice(i - a, i).flat()),
      bagOf(rightTokens.slice(j - b, j).flat()),
      renames,
    );
    simCache.set(key, value);
    return value;
  };
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= m; j += 1) {
      if (!i && !j) continue;
      let best = -Infinity;
      let how: [number, number] | null = null;
      if (i > 0 && score[i - 1]![j]! > best) {
        best = score[i - 1]![j]!;
        how = [1, 0];
      }
      if (j > 0 && score[i]![j - 1]! > best) {
        best = score[i]![j - 1]!;
        how = [0, 1];
      }
      for (const [a, b] of GROUPS) {
        if (a > i || b > j) continue;
        const sim = groupSim(i, a, j, b);
        if (sim < MATCH_FLOOR) continue;
        const gain = sim - MATCH_FLOOR - 0.04 * (a + b - 2);
        const candidate = score[i - a]![j - b]! + gain;
        if (candidate > best) {
          best = candidate;
          how = [a, b];
        }
      }
      score[i]![j] = best;
      move[i]![j] = how;
    }
  }
  const pairs: AlignedPair[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const [a, b] = move[i]![j]!;
    if (a && b) pairs.push([left.slice(i - a, i), right.slice(j - b, j), groupSim(i, a, j, b)]);
    i -= a;
    j -= b;
  }
  return pairs;
}

type Segment = { name: string | null; units: number[] };

/**
 * A source cut into functions — each function's own statements, nested
 * functions cut out into segments of their own — plus the loose statements.
 * Ports keep a function's statements in order but not the functions: a Go
 * closure is often a Java private method declared after its caller.
 */
function segmentsOf(source: Source): Segment[] {
  const owner = new Map<number, Segment>();
  const loose: Segment = { name: null, units: [] };
  const segments: Segment[] = [];
  for (const unit of source.units) {
    if (unit.kind !== 'code') continue;
    const name = functionName(unit, source.language);
    if (name) {
      const segment: Segment = { name, units: [unit.index] };
      segments.push(segment);
      owner.set(unit.index, segment);
      continue;
    }
    let home: Segment = loose;
    for (const at of ancestors(source, unit.index)) {
      const found = owner.get(at);
      if (found) {
        home = found;
        break;
      }
    }
    home.units.push(unit.index);
    owner.set(unit.index, home);
  }
  return [loose, ...segments];
}

export function alignSources(
  go: Source,
  target: Source,
  renames: ReadonlyMap<string, string>,
): { alignment: Alignment; pairs: AlignedPair[] } {
  const goSegments = segmentsOf(go);
  const targetSegments = segmentsOf(target);
  const pairs: AlignedPair[] = [];
  const pairedTarget = new Set<Segment>();
  const restGo: number[] = [];
  for (const segment of goSegments) {
    const twin = segment.name
      ? targetSegments.find(
          (candidate) => !pairedTarget.has(candidate) && candidate.name === segment.name,
        )
      : undefined;
    if (!twin) {
      restGo.push(...segment.units);
      continue;
    }
    pairedTarget.add(twin);
    pairs.push(...alignSequence(go, target, segment.units, twin.units, renames));
  }
  const restTarget = targetSegments
    .filter((segment) => !pairedTarget.has(segment))
    .flatMap((segment) => segment.units)
    .sort((a, b) => a - b);
  pairs.push(
    ...alignSequence(
      go,
      target,
      restGo.sort((a, b) => a - b),
      restTarget,
      renames,
    ),
  );
  const alignment: Alignment = new Map();
  for (const [goUnits, targetUnits, sim] of pairs) {
    for (const unit of goUnits) alignment.set(unit, { target: targetUnits, score: sim });
  }
  return { alignment, pairs };
}

/** Renames the port made, learned from statements the first pass aligned well. */
export function learnRenames(
  go: Source,
  target: Source,
  pairs: readonly AlignedPair[],
): Map<string, string> {
  const votes = new Map<string, Map<string, number>>();
  for (const [goUnits, targetUnits, sim] of pairs) {
    if (sim < 0.45) continue;
    const goIdents = goUnits.flatMap((index) =>
      canonicalTokens(go.units[index]!.text, 'go').filter((token) => token.ident),
    );
    const targetIdents = targetUnits.flatMap((index) =>
      canonicalTokens(target.units[index]!.text, target.language).filter((token) => token.ident),
    );
    const targetSet = new Set(targetIdents.map((token) => token.text));
    const goSet = new Set(goIdents.map((token) => token.text));
    const lonelyGo = [...goSet].filter((ident) => !targetSet.has(ident));
    const lonelyTarget = [...targetSet].filter((ident) => !goSet.has(ident));
    if (!lonelyGo.length || !lonelyTarget.length) continue;
    // Identifiers in the same relative position are the likeliest pair.
    const goOrder = goIdents.map((token) => token.text).filter((ident) => lonelyGo.includes(ident));
    const targetOrder = targetIdents
      .map((token) => token.text)
      .filter((ident) => lonelyTarget.includes(ident));
    goOrder.forEach((ident, position) => {
      const guess =
        targetOrder[
          Math.min(
            targetOrder.length - 1,
            Math.round((position * targetOrder.length) / goOrder.length),
          )
        ]!;
      const tally = votes.get(ident) ?? new Map<string, number>();
      tally.set(guess, (tally.get(guess) ?? 0) + sim);
      votes.set(ident, tally);
    });
  }
  const renames = new Map<string, string>();
  const claimed = new Map<string, number>();
  for (const [ident, tally] of votes) {
    const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
    const [best, weight] = ranked[0]!;
    const runnerUp = ranked[1]?.[1] ?? 0;
    if (weight < 0.9 || weight < 2 * runnerUp) continue;
    if ((claimed.get(best) ?? 0) >= weight) continue;
    claimed.set(best, weight);
    renames.set(ident, best);
  }
  return renames;
}

// ---------------------------------------------------------------------------
// Stage A: Go step statements → Go reference units.
// ---------------------------------------------------------------------------

type Atom = Readonly<{ text: string; key: string; unit: number }>;

const STEP_MATCH_FLOOR = 0.5;
/**
 * What a match must beat to be worth taking: one verbatim line outweighs two
 * near misses, so `q := …{root}` is not traded for the signature it resembles
 * just to let the next line match too.
 */
const STEP_GAIN_OFFSET = 0.35;
const STEP_CHAIN_BONUS = 0.1;

function squash(text: string): string {
  return text.replace(/\s+/g, '');
}

function isCloserText(text: string): boolean {
  return /^[}\])]+[;,)]*$/.test(text.trim());
}

export function referenceAtoms(go: Source): Atom[] {
  return go.units
    .filter((unit) => unit.kind === 'code')
    .flatMap((unit) =>
      formatStepCode(unit.text)
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !isCloserText(line))
        .map((line) => ({ text: line, key: squash(line), unit: unit.index })),
    );
}

type StepMatch = Readonly<{
  units: Map<number, number>;
  /** Share of the step's statements found in the Go reference. */
  coverage: number;
}>;

const CONTROL_HEAD = /^(?:}\s*)?(if|else|for|switch|select)\b/;

/** The code unit next to this one under the same parent, `step` places on. */
function siblingOf(go: Source, unit: number, step: 1 | -1): number | null {
  const parent = go.units[unit]!.parent;
  const siblings =
    parent == null
      ? go.units
          .filter((other) => other.parent == null && other.kind === 'code')
          .map((other) => other.index)
      : go.units[parent]!.children;
  const at = siblings.indexOf(unit);
  return at < 0 ? null : (siblings[at + step] ?? null);
}

/** Two statements of one kind: the same control keyword, or both plain statements. */
function sameShape(left: string, right: string): boolean {
  const head = (text: string) =>
    CONTROL_HEAD.exec(text)?.[1] ?? (/^(?:return|break|continue)\b/.exec(text)?.[0] || 'stmt');
  return head(left) === head(right) && /\{$/.test(left) === /\{$/.test(right);
}

/** Names a Go statement assigns, or null when it assigns nothing. */
function assignedNames(text: string): Set<string> | null {
  const head = /^([\w\s,.[\]*()]+?)\s*(?::=|[-+*/%&|^]?=|<<=|>>=)(?!=)/.exec(text);
  return head ? new Set(head[1]!.match(/[A-Za-z_]\w*/g) ?? []) : null;
}

/**
 * Two assignments to different names are different statements however alike
 * their right-hand sides read: `first := strs[0]` is not `c := strs[0][i]`.
 */
function assignsSameNames(left: string, right: string): boolean {
  const a = assignedNames(left);
  const b = assignedNames(right);
  if (!a || !b) return true;
  return [...a].some((name) => b.has(name));
}

export function matchStep(
  stepLines: readonly string[],
  go: Source,
  atoms: readonly Atom[],
): StepMatch {
  const wanted = stepLines
    .map((line) => ({ text: line.trim(), depth: /^\t*/.exec(line)![0].length }))
    .filter((line) => line.text && !isCloserText(line.text));
  const n = wanted.length;
  const m = atoms.length;
  const sims = wanted.map(({ text }) => {
    const key = squash(text);
    const bag = bagOf(canonicalTokens(text, 'go'));
    return atoms.map((atom) =>
      // Verbatim beats merely equivalent: `best := sum` is the declaration,
      // not the later `best = sum` that canonicalises to the same tokens.
      atom.key === key
        ? 1
        : Math.min(0.9, similarity(bag, bagOf(canonicalTokens(atom.text, 'go')), new Map())) *
          (assignsSameNames(text, atom.text) ? 1 : 0.7),
    );
  });
  // Two-state alignment: `best` over prefixes, `ending` with line i on atom j.
  // Consecutive step lines on consecutive reference statements earn a bonus,
  // so a step's `l++; r--` lands on the adjacent pair, not on two stray
  // copies of those lines elsewhere in the solution.
  const grid = () => Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const best = grid();
  const ending = grid();
  const chained: boolean[][] = Array.from({ length: n + 1 }, () =>
    new Array<boolean>(m + 1).fill(false),
  );
  const via: ('match' | 'up' | 'left')[][] = Array.from({ length: n + 1 }, () =>
    new Array<'match' | 'up' | 'left'>(m + 1).fill('up'),
  );
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const sim = sims[i - 1]![j - 1]!;
      ending[i]![j] = -Infinity;
      if (sim >= STEP_MATCH_FLOOR) {
        const gain = sim - STEP_GAIN_OFFSET;
        const fresh = best[i - 1]![j - 1]! + gain;
        const chain =
          i > 1 && j > 1 && ending[i - 1]![j - 1]! > -Infinity
            ? ending[i - 1]![j - 1]! + gain + STEP_CHAIN_BONUS
            : -Infinity;
        chained[i]![j] = chain > fresh;
        ending[i]![j] = Math.max(fresh, chain);
      }
      const up = best[i - 1]![j]!;
      const left = best[i]![j - 1]!;
      const here = ending[i]![j]!;
      if (here > up && here > left) {
        best[i]![j] = here;
        via[i]![j] = 'match';
      } else if (up >= left) {
        best[i]![j] = up;
        via[i]![j] = 'up';
      } else {
        best[i]![j] = left;
        via[i]![j] = 'left';
      }
    }
  }
  const matchedUnit: (number | null)[] = new Array<number | null>(n).fill(null);
  const matchedSim: number[] = new Array<number>(n).fill(0);
  let i = n;
  let j = m;
  let inChain = false;
  while (i > 0 && j > 0) {
    if (inChain || via[i]![j] === 'match') {
      matchedUnit[i - 1] = atoms[j - 1]!.unit;
      matchedSim[i - 1] = sims[i - 1]![j - 1]!;
      inChain = chained[i]![j]!;
      i -= 1;
      j -= 1;
    } else if (via[i]![j] === 'up') i -= 1;
    else j -= 1;
  }
  const taken = new Set(matchedUnit.filter((unit): unit is number => unit != null));
  // A verbatim line the in-order pass skipped (the step quotes two functions in
  // the other order) is still that line.
  wanted.forEach((line, index) => {
    if (matchedUnit[index] != null) return;
    const exact = atoms.find((atom) => atom.key === squash(line.text) && !taken.has(atom.unit));
    if (!exact) return;
    taken.add(exact.unit);
    matchedUnit[index] = exact.unit;
    matchedSim[index] = 1;
  });
  // A paraphrased statement between found ones (`exp >>= 1` after `x *= x`,
  // where the reference halves `N /= 2`) is the reference's statement in that
  // same place, when it has the same shape and the place is free.
  for (let changed = true; changed;) {
    changed = false;
    wanted.forEach((line, index) => {
      if (matchedUnit[index] != null) return;
      const before = index > 0 ? matchedUnit[index - 1] : null;
      const after = index + 1 < n ? matchedUnit[index + 1] : null;
      const candidates = [
        before != null ? siblingOf(go, before, 1) : null,
        after != null ? siblingOf(go, after, -1) : null,
      ];
      for (const unit of candidates) {
        if (unit == null || taken.has(unit) || !sameShape(line.text, go.units[unit]!.text))
          continue;
        taken.add(unit);
        matchedUnit[index] = unit;
        matchedSim[index] = STEP_MATCH_FLOOR;
        changed = true;
        return;
      }
    });
  }
  // A paraphrased header (`if isOpen(ch) {`) is still the header of the block
  // its matched body lines live in: name it by that block's own header.
  wanted.forEach((line, index) => {
    if (matchedUnit[index] != null || !/\{$/.test(line.text)) return;
    const keyword = CONTROL_HEAD.exec(line.text)?.[1];
    if (!keyword) return;
    const parents = new Set<number>();
    for (let k = index + 1; k < n && wanted[k]!.depth > line.depth; k += 1) {
      const unit = matchedUnit[k];
      if (wanted[k]!.depth !== line.depth + 1 || unit == null) continue;
      const parent = go.units[unit]!.parent;
      if (parent != null) parents.add(parent);
    }
    if (parents.size !== 1) return;
    const parent = [...parents][0]!;
    if (taken.has(parent) || CONTROL_HEAD.exec(go.units[parent]!.text)?.[1] !== keyword) return;
    taken.add(parent);
    matchedUnit[index] = parent;
    matchedSim[index] = STEP_MATCH_FLOOR;
  });
  const units = new Map<number, number>();
  let weighed = 0;
  let found = 0;
  wanted.forEach((line, index) => {
    const weight = total(bagOf(canonicalTokens(line.text, 'go'))) || 1;
    weighed += weight;
    const unit = matchedUnit[index];
    if (unit == null) return;
    found += weight * matchedSim[index]!;
    units.set(unit, Math.max(units.get(unit) ?? 0, matchedSim[index]!));
  });
  return { units, coverage: weighed ? found / weighed : 0 };
}
