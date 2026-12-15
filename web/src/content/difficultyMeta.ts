import {
  GENERATED_DIFFICULTY_BANDS,
  GENERATED_DIFFICULTY_CALIBRATION,
  GENERATED_DIFFICULTY_SIGNAL_KEYS,
  GENERATED_DIFFICULTY_STATS,
} from './_generated/difficultyCalibration';
import type { Difficulty } from './types';
import { normalizeDifficulty } from './difficultyLevel';
export { normalizeDifficulty, canonicalProblemDifficulty } from './difficultyLevel';

const DIFFICULTY_HINTS: Readonly<Record<Difficulty, string>> = {
  Easy: 'Straightforward with a familiar pattern or small twist.',
  Medium: 'Combines ideas or needs careful edge-case handling.',
  Hard: 'Multiple concepts, tight constraints, or non-obvious insight.',
};

const DIFFICULTY_CONTEXT: Readonly<Record<Difficulty, string>> = {
  Easy: 'Good warmup — aim to solve cleanly on the first pass.',
  Medium: 'Typical interview depth for this topic.',
  Hard: 'Expect deeper reasoning and trade-off discussion.',
};

/** Two short lines for the difficulty hover popover. */
export function difficultyPopoverLines(value: string): [string, string] {
  const level = normalizeDifficulty(value);
  if (!level) {
    return ['Difficulty rates expected effort.', `Rated ${value.trim() || 'unknown'}.`];
  }
  return [DIFFICULTY_HINTS[level], DIFFICULTY_CONTEXT[level]];
}

export const DIFFICULTY_LADDER: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

/**
 * Difficulty calibration (see scripts/build-difficulty-calibration.mts).
 *
 * The imported corpus rates 338 of 381 problems "Medium" because that is the
 * importer's fallback, so the shipped label carried almost no information. The
 * calibration re-derives a level from measurable properties of each problem and
 * — crucially — leaves the 43 provably authored Easy/Hard values untouched.
 *
 * These two constants are the model's only tunable knobs; they live here rather
 * than in the generator so the runtime, the generator and the test all read the
 * same numbers.
 */
export const DIFFICULTY_SIGNAL_KEYS = GENERATED_DIFFICULTY_SIGNAL_KEYS;

/**
 * Score cut-points, chosen to land the corpus near the published mix of the
 * reference catalogues (~25% Easy / ~55% Medium / ~20% Hard) while keeping the
 * highest exact agreement with the authored values available at that mix.
 */
export const DIFFICULTY_BANDS = GENERATED_DIFFICULTY_BANDS;

export type DifficultySignalKey = (typeof DIFFICULTY_SIGNAL_KEYS)[number];

type DifficultyProvenance = 'reviewed' | 'authored' | 'derived';

export interface CalibratedDifficulty {
  level: Difficulty;
  /**
   * 'reviewed' means a reviewer set it against the reference solution;
   * 'authored' means a human set it on import. The model touched neither.
   */
  source: DifficultyProvenance;
  score: number;
  signals: Readonly<Record<DifficultySignalKey, number>>;
}

/** Human-readable name for each signal, for the "why" list in the UI. */
const SIGNAL_LABEL: Readonly<Record<DifficultySignalKey, string>> = {
  size: 'Solution length',
  nesting: 'Nesting depth',
  controlFlow: 'Control flow',
  asymptotic: 'Asymptotic class',
  concepts: 'Distinct concepts',
  technique: 'Technique weight',
  curriculum: 'Curriculum position',
};

export function difficultySignalLabel(key: DifficultySignalKey): string {
  return SIGNAL_LABEL[key];
}

/**
 * Calibration for a problem, or null when it is not in the bundled corpus
 * (a DB-authored problem the generator has never seen). Callers must keep
 * rendering the catalog's own difficulty in that case.
 */
// Keyed by a Map so a problem id that collides with an Object prototype member
// ("constructor", "toString") resolves to nothing rather than to a function.
const CALIBRATION_BY_ID = new Map(Object.entries(GENERATED_DIFFICULTY_CALIBRATION));

export function calibratedDifficulty(
  item: { id: string; pluginId?: string | undefined } | undefined,
): CalibratedDifficulty | null {
  if (!item) return null;
  return (
    (item.pluginId ? CALIBRATION_BY_ID.get(item.pluginId) : undefined) ??
    CALIBRATION_BY_ID.get(item.id) ??
    null
  );
}

/** Corpus-level calibration stats — coverage, agreement, resulting mix. */
export const DIFFICULTY_CALIBRATION_STATS = GENERATED_DIFFICULTY_STATS;

/**
 * One line explaining where a shown difficulty came from.
 *
 * Both lines are deliberately literal about what the data proves. "Authored"
 * only means the imported definition carried a rating other than the importer's
 * blanket "Medium" — 34 of the 43 come from the upstream problem manifest, so
 * claiming a human typed it here would be more than the data supports. And the
 * derived line names all seven signals, because the panel lists them by name.
 */
export function difficultyProvenanceLine(calibration: CalibratedDifficulty | null): string | null {
  if (!calibration) return null;
  if (calibration.source === 'reviewed') {
    return 'Reviewed by hand — this level was set after checking the problem against its reference solution.';
  }
  if (calibration.source === 'authored') {
    return 'Rated by the source — this level came with the problem definition and was not derived here.';
  }
  // Built from SIGNAL_LABEL so the sentence cannot drift out of sync with the
  // signals the panel lists underneath it.
  const named = DIFFICULTY_SIGNAL_KEYS.map((key) => SIGNAL_LABEL[key].toLowerCase());
  return `Estimated here — most imported problems ship as “Medium” by default, so this level is derived from ${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}.`;
}

/**
 * The signals that actually moved a derived rating, strongest first. Zero-weight
 * signals are dropped: listing "Nesting depth: 0" is noise, not an explanation.
 */
export function difficultyDrivers(
  calibration: CalibratedDifficulty | null,
): { key: DifficultySignalKey; label: string; weight: number }[] {
  if (!calibration || calibration.source !== 'derived') return [];
  return DIFFICULTY_SIGNAL_KEYS.map((key) => ({
    key,
    label: SIGNAL_LABEL[key],
    weight: calibration.signals[key],
  }))
    .filter((signal) => signal.weight !== 0)
    .sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight) || a.key.localeCompare(b.key));
}

export function difficultyLadderHeights(level: Difficulty): readonly number[] {
  const index = DIFFICULTY_LADDER.indexOf(level);
  return DIFFICULTY_LADDER.map((_, step) => {
    const base = 0.34 + step * 0.22;
    return step <= index ? base : base * 0.42;
  });
}
