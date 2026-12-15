import {
  answerOf,
  piecesAt,
  shipDays,
  simulateCanonical,
  type ThresholdLevel,
  type ThresholdMode,
} from '@/surfaces/learning/dojo/games/search-answer/engine/threshold';
import { countLabel } from '@/lib/utils/plural';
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
  'Ask, do not read',
  'The one-way slide',
  'A costly question',
  'Do not cut the answer away',
  'The last value standing',
];

/**
 * Slot 5 draws its direction from the problem's own stream, so MECHANICS[4] is
 * the only line that must hold for either direction. The other four slots have
 * a fixed mode and may name it.
 */
const MODES: readonly (ThresholdMode | 'either')[] = [
  'capacity',
  'pieces',
  'capacity',
  'pieces',
  'either',
];

const EITHER_MODE: readonly ThresholdMode[] = ['capacity', 'pieces'];

const MECHANICS = [
  'The dial searches capacities, never the package list: for any capacity you can ask whether the run fits the day budget, and that one answer is all the halving needs.',
  'Cutting longer never yields more pieces — often it yields exactly as many — so every yes sits below every no on the dial, and that one-way slide is what makes throwing half the range away legitimate.',
  'The loop body here is a whole greedy pass, not a comparison; an expensive feasibility check is fine when only about log2 of them ever run.',
  'A cut length the check accepts is still a candidate, so it has to stay inside the window — throw it out and the boundary can leave with it.',
  'The window only ever holds values no check has ruled out, so the moment it is one value wide that value is the answer.',
];

/**
 * Every window is a power of two wide, so a probe halves it exactly and par is
 * 2·log2(width) whichever way the verdicts fall. Widths run 2^(base+step), so
 * Easy lands on the low end of each window and Hard on the high end.
 */
const WIDTH_EXPONENTS = [2, 3, 4, 4, 5];

/** Calibrated against the authored Threshold Gate ladder (4, 6, 8, 8, 10 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 4, max: 8 },
  { min: 6, max: 10 },
  { min: 8, max: 12 },
  { min: 8, max: 12 },
  { min: 10, max: 14 },
];

/** The smallest truck that clears the run inside the budget. */
function smallestCapacity(values: readonly number[], budget: number): number {
  const floor = Math.max(...values);
  const ceiling = values.reduce((total, value) => total + value, 0);
  for (let capacity = floor; capacity <= ceiling; capacity += 1) {
    if (shipDays(values, capacity) <= budget) return capacity;
  }
  return ceiling;
}

/** The longest cut that still yields the target number of pieces. */
function longestCut(values: readonly number[], budget: number): number {
  for (let length = Math.max(...values); length >= 1; length -= 1) {
    if (piecesAt(values, length) >= budget) return length;
  }
  return 1;
}

/**
 * Place a window of the wanted width around the answer so the boundary lands
 * STRICTLY inside the dial — never on an end. `floor` is the lowest value the
 * dial may hold: 1 for a cut length, and the heaviest package for a capacity,
 * since no truck below it can ship at all.
 *
 * An end is not a legal home for the boundary. With the answer at `lo` every
 * probe comes back yes and with it at `hi` every probe comes back no, so the
 * level degenerates into a rote key pattern in which one of the two verdict
 * keys is never once correct — and choosing between them is the entire skill
 * this game drills. Returns null when the answer sits on the floor itself: no
 * window can then keep a value below it, and re-rolling the offset alone can
 * never help, so the caller has to redraw the whole board.
 */
function windowAround(
  rng: ArcadeRng,
  answer: number,
  width: number,
  floor: number,
): { lo: number; hi: number } | null {
  // `lo` has to leave at least one value under the answer and one over it.
  const maxOffset = Math.min(width - 2, answer - floor);
  if (maxOffset < 1) return null;
  const lo = answer - rng.int(1, maxOffset);
  return { lo, hi: lo + width - 1 };
}

/** One binary-search-on-the-answer ladder — this problem's own floodgate dial. */
export function buildThresholdArcadeLevels(spec: ProblemArcadeSpec): ThresholdLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|threshold`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<ThresholdLevel>(() => {
      const slot = MODES[index]!;
      const mode: ThresholdMode = slot === 'either' ? rng.pick(EITHER_MODE) : slot;
      const width = 2 ** (WIDTH_EXPONENTS[index]! + step);
      // Slot size varies too, so no two slots of one problem can collide on
      // board data even when their windows happen to match.
      const n = Math.min(10, 4 + index + step);

      let values: number[];
      let budget: number;
      let answer: number;
      let floor: number;
      if (mode === 'capacity') {
        values = Array.from({ length: n }, () => rng.int(3, 14));
        budget = rng.int(2, n - 1);
        answer = smallestCapacity(values, budget);
        floor = Math.max(...values);
      } else {
        values = Array.from({ length: n }, () => rng.int(8, 60));
        budget = rng.int(n, 3 * n);
        answer = longestCut(values, budget);
        floor = 1;
      }
      const placed = windowAround(rng, answer, width, floor);
      const lo = placed?.lo ?? floor;
      const hi = lo + width - 1;

      const draft: ThresholdLevel = {
        id: arcadeLevelId(index),
        title,
        objective:
          mode === 'capacity'
            ? `Find the SMALLEST capacity that clears ${countLabel(n, 'package')} in ${countLabel(budget, 'day')}. The dial spans ${lo} to ${hi}.`
            : `Find the LONGEST cut that still yields ${countLabel(budget, 'piece')} from ${countLabel(n, 'ribbon')}. The dial spans ${lo} to ${hi}.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        mode,
        values,
        budget,
        lo,
        hi,
        par: 12,
      };
      // A dial whose boundary fell outside the window is not a level: the search
      // would settle on an end of the range that nothing justifies. Neither is
      // one whose boundary sits ON an end — every probe would return the same
      // verdict, and half the keyboard would go unused for the whole level.
      // Rejecting draws a fresh board from the problem's own stream.
      const boundary = answerOf(draft);
      const interior = boundary !== null && boundary > lo && boundary < hi;
      if (placed === null || boundary !== answer || !interior) {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
