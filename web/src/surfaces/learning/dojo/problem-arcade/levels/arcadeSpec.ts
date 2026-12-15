import { PROBLEM_ARCADE_LEVEL_IDS } from '@/content/dojo/problem-arcade/problemArcadeEngines';
import type { ProblemDojoSeed } from '@/content/dojo/problem/problemDojoSeedTypes';

/** Everything a generated level needs from the problem it belongs to. */
export interface ProblemArcadeSpec {
  pluginId: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  pattern: string;
  statement: string;
  invariant: string;
  nextMove: string;
  guardrail: string;
  proof: string;
  timeComplexity?: string;
  spaceComplexity?: string;
}

/** The problem's own seed is the only input to its board data and its copy. */
export function problemArcadeSpecFromSeed(seed: ProblemDojoSeed): ProblemArcadeSpec {
  return {
    pluginId: seed.id,
    title: seed.title,
    difficulty: seed.difficulty,
    pattern: seed.training.pattern,
    statement: seed.training.statement,
    invariant: seed.training.invariant,
    nextMove: seed.training.nextMove,
    guardrail: seed.training.guardrail,
    proof: seed.training.proof,
    timeComplexity: seed.training.complexity.time,
    spaceComplexity: seed.training.complexity.space,
  };
}

export interface ArcadeRng {
  /** Whole number in [min, max]. */
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  shuffle: <T>(items: readonly T[]) => T[];
}

function fnv1a(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * One problem's board data must be the same on every device and every visit —
 * it is the identity of that problem's game — so every generator draws from a
 * stream seeded by the problem id, never Math.random.
 */
export function arcadeRng(seedText: string): ArcadeRng {
  let state = fnv1a(seedText) || 1;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));
  return {
    int,
    pick: <T>(items: readonly T[]): T => items[int(0, items.length - 1)]!,
    shuffle: <T>(items: readonly T[]): T[] => {
      const copy = [...items];
      for (let index = copy.length - 1; index > 0; index -= 1) {
        const swap = int(0, index);
        [copy[index], copy[swap]] = [copy[swap]!, copy[index]!];
      }
      return copy;
    },
  };
}

/** Bigger boards for harder problems, so the ladder matches the problem. */
export function difficultyStep(difficulty: ProblemArcadeSpec['difficulty']): number {
  return difficulty === 'Hard' ? 2 : difficulty === 'Medium' ? 1 : 0;
}

export function arcadeLevelId(index: number): string {
  return PROBLEM_ARCADE_LEVEL_IDS[index]!;
}

export interface ParWindow {
  min: number;
  max: number;
}

/**
 * A generated board has to sit in the same par range the hand-authored levels of
 * that game use, or the ladder reads wrong: a level that ends in one action is
 * not a level, and a 200-action slog is not a level either. Draw candidates from
 * the problem's own stream until one lands in the window; if none does, keep the
 * closest, so a board always exists.
 */
export function pickArcadeLevel<T extends { par: number }>(
  build: (attempt: number) => T,
  window: ParWindow,
  attempts = 24,
): T {
  let best: T | null = null;
  let bestMiss = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const candidate = build(attempt);
    if (candidate.par >= window.min && candidate.par <= window.max) return candidate;
    const miss =
      candidate.par < window.min ? window.min - candidate.par : candidate.par - window.max;
    if (miss < bestMiss) {
      best = candidate;
      bestMiss = miss;
    }
  }
  return best!;
}

const FIXED_RECALL_CASE = /\d|["“”]|\[[^\]]+\]|→/;

function boardSafeTrainingLine(line: string): string {
  return line
    .split(/(?<=\.)\s+/)
    .filter((sentence) => !FIXED_RECALL_CASE.test(sentence))
    .join(' ');
}

/** Pair a board mechanic with problem-specific teaching that fits any generated board. */
export function arcadeLesson(spec: ProblemArcadeSpec, index: number, mechanic: string): string {
  // Numbers, quoted values and diagrams in Recall's invariants and guardrails
  // often describe its fixed case, not the generated game's current board.
  const lines = [
    spec.statement,
    boardSafeTrainingLine(spec.invariant),
    `The pattern is ${spec.pattern}.`,
    boardSafeTrainingLine(spec.guardrail),
    spec.proof,
  ];
  const line = lines[index % lines.length]!;
  return line ? `${mechanic} ${line}` : mechanic;
}
