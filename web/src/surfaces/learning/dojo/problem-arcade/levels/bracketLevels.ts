import {
  simulateCanonical,
  type BracketLevel,
  type BracketToken,
} from '@/surfaces/learning/dojo/games/brackets/engine/brackets';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ArcadeRng,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = [
  'Nest and unwind',
  'Deep nesting',
  'The wrong partner',
  'Closing thin air',
  'The long bay',
];

const MECHANICS = [
  'The stack remembers what you are still inside of; a closer may only match the top.',
  'Depth costs stack height, never a second pass — the scan stays O(n).',
  'A closer whose partner is not on top can never be repaired by a later token.',
  'An empty stack means there is nothing to close: that check comes first for a reason.',
  'Push once, pop once — one pass decides the whole string.',
];

/** Calibrated against the authored Bracket Bay ladder (6, 8, 3, 3, 14 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 4, max: 8 },
  { min: 6, max: 12 },
  { min: 3, max: 8 },
  { min: 3, max: 8 },
  { min: 10, max: 20 },
];

const PAIRS: readonly [BracketToken, BracketToken][] = [
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
];

/** A balanced string: either nest a pair around the rest, or lay two side by side. */
function balanced(rng: ArcadeRng, pairs: number): BracketToken[] {
  if (pairs <= 0) return [];
  const [open, close] = rng.pick(PAIRS);
  if (pairs === 1) return [open, close];
  const inside = rng.int(0, pairs - 1);
  return [open, ...balanced(rng, inside), close, ...balanced(rng, pairs - 1 - inside)];
}

/** One bracket-scanning ladder — this problem's own strings, valid and broken. */
export function buildBracketArcadeLevels(spec: ProblemArcadeSpec): BracketLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|brackets`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const pairs = Math.min(8, 3 + index + step);
    return pickArcadeLevel<BracketLevel>(() => {
      let tokens = balanced(rng, pairs);
      if (index === 2) {
        // Swap one closer for the wrong partner: the classic mismatch break.
        const closers = tokens.flatMap((token, at) =>
          token === ')' || token === ']' || token === '}' ? [at] : [],
        );
        const at = closers[rng.int(0, closers.length - 1)]!;
        const wrong = PAIRS.map(([, close]) => close).filter((close) => close !== tokens[at]);
        tokens = tokens.map((token, position) => (position === at ? rng.pick(wrong) : token));
      } else if (index === 3) {
        // A closer with nothing open in front of it.
        tokens = [...tokens, rng.pick(PAIRS.map(([, close]) => close))];
      }
      const draft: BracketLevel = {
        id: arcadeLevelId(index),
        title,
        objective:
          index === 2 || index === 3
            ? 'Scan until the string provably breaks — then call it.'
            : `Scan ${tokens.length} tokens and decide: valid or not?`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        tokens,
        par: tokens.length,
      };
      const run = simulateCanonical(draft);
      // The two break levels must actually break, and the others must not.
      const wantsInvalid = index === 2 || index === 3;
      if ((run.outcome === 'invalid') !== wantsInvalid) {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
      return { ...draft, par: run.actions };
    }, PAR_WINDOWS[index]!);
  });
}
