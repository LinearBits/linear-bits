import {
  simulateCanonical,
  type DigitOp,
  type DigitsLevel,
} from '@/surfaces/learning/dojo/games/digit-math/engine/digits';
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
  'Peel a number',
  'Same loop, new fold',
  'Columns without spill',
  'The carry ripple',
  'The whole mill',
];

const MECHANICS = [
  'The mill grinds one digit per turn: n mod 10 claims the last digit, then dividing by ten drops it for good.',
  'Digit-sum is the same two-line loop with a different fold: each peeled digit lands in a running total instead of a new number.',
  'Column addition is the digit loop walked on two numbers at once: add the ones digits, keep the ones, pass the ten along.',
  'A carry chain is the loop refusing to stop: every column overflows into the next, and the last spill becomes a brand-new digit.',
  'Reverse, sum, add — one loop wearing three hats: take n mod 10, divide by ten, and let a carry ride when two numbers grind together.',
];

/** Calibrated against the authored Digit Mill ladder (4, 5, 4, 4, 8 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 3, max: 7 },
  { min: 3, max: 8 },
  { min: 3, max: 9 },
  { min: 4, max: 10 },
  { min: 6, max: 16 },
];

/** A number with exactly `digits` digits; the ones digit stays nonzero when asked. */
function numberWithDigits(rng: ArcadeRng, digits: number, lastNonZero: boolean): number {
  let value = rng.int(1, 9);
  for (let place = 1; place < digits; place += 1) {
    const last = place === digits - 1;
    value = value * 10 + (last && lastNonZero ? rng.int(1, 9) : rng.int(0, 9));
  }
  return value;
}

/** Two stacked numbers whose columns never reach ten — the lamp stays dark. */
function noCarryPair(rng: ArcadeRng, cols: number): { a: number; b: number } {
  let a = 0;
  let b = 0;
  for (let place = cols - 1; place >= 0; place -= 1) {
    const leading = place === cols - 1;
    const digitA = leading ? rng.int(1, 8) : rng.int(0, 8);
    const digitB = leading ? rng.int(1, 9 - digitA) : rng.int(0, 9 - digitA);
    a = a * 10 + digitA;
    b = b * 10 + digitB;
  }
  return { a, b };
}

/** Two stacked numbers where every column spills — the 99 + 1 style ripple. */
function carryChainPair(rng: ArcadeRng, cols: number): { a: number; b: number } {
  let a = 0;
  let b = 0;
  for (let place = cols - 1; place >= 0; place -= 1) {
    // The ones column must reach ten on its own; later columns ride a carry in.
    const floor = place === 0 ? 10 : 9;
    const digitA = rng.int(Math.max(1, floor - 9), 9);
    const digitB = rng.int(Math.max(place === cols - 1 ? 1 : 0, floor - digitA), 9);
    a = a * 10 + digitA;
    b = b * 10 + digitB;
  }
  return { a, b };
}

/** One digit-loop ladder — this problem's own numbers to grind. */
export function buildDigitsArcadeLevels(spec: ProblemArcadeSpec): DigitsLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|digits`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<DigitsLevel>(() => {
      const size = 3 + step + rng.int(0, 1);
      const ops: DigitOp[] = [];
      let objective = '';
      if (index === 0) {
        const n = numberWithDigits(rng, size, true);
        ops.push({ kind: 'reverse', n });
        objective = `Reverse ${n} — peel the last digit until the mill runs empty.`;
      } else if (index === 1) {
        const n = numberWithDigits(rng, size, true);
        ops.push({ kind: 'sum', n });
        objective = `Sum the digits of ${n} with the same mod-and-divide peel.`;
      } else if (index === 2) {
        const pair = noCarryPair(rng, size);
        ops.push({ kind: 'add', a: pair.a, b: pair.b });
        objective = `Add ${pair.a} + ${pair.b} — no column spills, the lamp stays dark.`;
      } else if (index === 3) {
        const pair = carryChainPair(rng, size);
        ops.push({ kind: 'add', a: pair.a, b: pair.b });
        objective = `Add ${pair.a} + ${pair.b} and ride the carry through every column.`;
      } else {
        const n = numberWithDigits(rng, 3 + step, true);
        const a = numberWithDigits(rng, size, false);
        const b = numberWithDigits(rng, size, false);
        ops.push({ kind: 'reverse', n }, { kind: 'add', a, b });
        objective = `Reverse ${n}, then add ${a} + ${b} — the same loop does both jobs.`;
      }
      const draft: DigitsLevel = {
        id: arcadeLevelId(index),
        title,
        objective,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        ops,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A generated op the canonical run cannot grind down is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
