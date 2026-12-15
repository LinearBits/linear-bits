import {
  answerOf,
  applyMove,
  canonicalMove,
  createState,
  referenceAnswer,
  simulateCanonical,
  type CarryLevel,
  type CarryMode,
  type CarryMoveKind,
  type CarryState,
} from '@/surfaces/learning/dojo/games/running-scan/engine/carry';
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

/**
 * Which register each problem carries. Keyed on the problem id, never on a word
 * of its pattern: "max" alone would put the product problem on the profit
 * board, which never swaps anything.
 */
const TRACKS: Record<string, CarryMode> = {
  'prep-arrays-max-profit-selling-stocks': 'stock',
  'prep-arrays-max-product-of-subarray': 'product',
  'prep-arrays-jump-game': 'reach',
};

const DEFAULT_MODE: CarryMode = 'stock';

/** Product registers above this stop being numbers a learner reads at a glance. */
const MAX_MAGNITUDE = 400;

/** The textbook walk over a board, one canonical key and the state it left per step. */
interface Trace {
  steps: Array<{ kind: CarryMoveKind; at: number; before: CarryState; after: CarryState }>;
  end: CarryState;
}

function traceOf(level: CarryLevel): Trace {
  let state = createState(level);
  const steps: Trace['steps'] = [];
  for (let guard = 0; guard <= 2 * level.nums.length + 4 && !state.done; guard += 1) {
    const kind = canonicalMove(level, state)!;
    const result = applyMove(level, state, { kind });
    if (!result.ok) break;
    steps.push({ kind, at: state.i, before: state, after: result.state });
    state = result.state;
  }
  return { steps, end: state };
}

interface Rung {
  title: string;
  mechanic: string;
  window: ParWindow;
  /** One candidate row for this rung, drawn from the problem's own stream. */
  draw: (rng: ArcadeRng, size: number) => number[];
  /** Whether the canonical walk over that row really teaches this rung's mechanic. */
  fits: (level: CarryLevel, trace: Trace) => boolean;
}

const kindsOf = (trace: Trace): CarryMoveKind[] => trace.steps.map((step) => step.kind);
const count = (trace: Trace, kind: CarryMoveKind): number =>
  trace.steps.filter((step) => step.kind === kind).length;

/** stock: a row that falls from `start` by 1..3 a day for `days` days. */
function falling(rng: ArcadeRng, start: number, days: number, flat = false): number[] {
  const row = [start];
  for (let day = 1; day < days; day += 1) {
    row.push(Math.max(1, row[day - 1]! - rng.int(flat ? 0 : 1, 3)));
  }
  return row;
}

const STOCK: readonly Rung[] = [
  {
    title: 'A dip, then a rise',
    mechanic:
      'While prices fall every day is a new low (b); once they climb, every day sells for more than the last trade (s) — minP stays on the bottom of the dip.',
    window: { min: 5, max: 7 },
    draw: (rng, size) => {
      const dip = falling(rng, rng.int(8, 12), rng.int(2, 3));
      const rise = [dip[dip.length - 1]!];
      while (dip.length + rise.length - 1 < 5 + size) {
        rise.push(rise[rise.length - 1]! + rng.int(1, 3));
      }
      return [...dip, ...rise.slice(1)];
    },
    fits: (_level, trace) => {
      const kinds = kindsOf(trace);
      const firstSell = kinds.indexOf('sell');
      return (
        firstSell >= 2 &&
        kinds.slice(0, firstSell).every((kind) => kind === 'low') &&
        kinds.slice(firstSell).every((kind) => kind === 'sell')
      );
    },
  },
  {
    title: 'Prices only fall',
    mechanic:
      'When no day ever beats an earlier one, best never leaves 0: each day is a new low or, on an equal price, a hold — the answer is 0, not a loss.',
    window: { min: 5, max: 8 },
    draw: (rng, size) => falling(rng, rng.int(9, 14), 5 + size + rng.int(0, 1), true),
    fits: (_level, trace) =>
      trace.end.best === 0 && count(trace, 'hold') >= 1 && count(trace, 'low') >= 3,
  },
  {
    title: 'A low that comes too late',
    mechanic:
      'A new low after the first trade moves minP but not best: the old trade stays on the books, and nothing after the low climbs far enough above it to replace it.',
    window: { min: 6, max: 9 },
    draw: (rng, size) => {
      const buy = rng.int(3, 5);
      const gap = rng.int(5, 7);
      const low = rng.int(1, buy - 1);
      const after = Array.from({ length: 2 + size }, () => rng.int(low + 1, low + gap - 1));
      return [buy, buy + gap, rng.int(buy + 1, buy + gap - 1), low, ...after];
    },
    fits: (_level, trace) => {
      const kinds = kindsOf(trace);
      const firstSell = kinds.indexOf('sell');
      const lateLow = kinds.indexOf('low', firstSell);
      return (
        firstSell > 0 &&
        lateLow > firstSell &&
        !kinds.slice(lateLow).includes('sell') &&
        kinds.slice(lateLow).includes('hold')
      );
    },
  },
  {
    title: 'A later low that wins',
    mechanic:
      'This time the new low pays off: a later price beats the old best measured from the NEW minP, so best moves to a trade that buys after the first one sold.',
    window: { min: 6, max: 10 },
    draw: (rng, size) => {
      const buy = rng.int(4, 7);
      const gain = rng.int(2, 4);
      const low = rng.int(1, buy - 1);
      const peak = low + gain + rng.int(1, 4);
      return [
        buy,
        buy + gain,
        rng.int(buy + 1, buy + gain),
        low,
        ...Array.from({ length: size }, () => rng.int(low + 1, low + gain)),
        peak,
        rng.int(low + 1, peak - 1),
      ];
    },
    fits: (_level, trace) => {
      const kinds = kindsOf(trace);
      const firstSell = kinds.indexOf('sell');
      const lateLow = kinds.indexOf('low', firstSell);
      return firstSell > 0 && lateLow > firstSell && kinds.indexOf('sell', lateLow) > lateLow;
    },
  },
  {
    title: 'The whole row',
    mechanic:
      'A longer row mixes all three: every day is exactly one of new low, better sell or hold — a new low can never be a new best — so n days cost n keys and O(1) space.',
    window: { min: 9, max: 13 },
    draw: (rng, size) => Array.from({ length: 9 + size + rng.int(0, 2) }, () => rng.int(1, 15)),
    fits: (_level, trace) => {
      const kinds = kindsOf(trace);
      return (
        count(trace, 'low') >= 3 &&
        count(trace, 'sell') >= 2 &&
        count(trace, 'hold') >= 2 &&
        kinds.indexOf('low', kinds.indexOf('sell')) > 0
      );
    },
  },
];

const positive = (rng: ArcadeRng): number => rng.pick([1, 2, 2, 3, 3]);
const negative = (rng: ArcadeRng): number => -rng.int(1, 3);

/** Indices ≥ 1 of the values the loop has to swap on. */
const negativesAfterSeed = (nums: readonly number[]): number[] =>
  nums.flatMap((value, index) => (index >= 1 && value < 0 ? [index] : []));

const PRODUCT: readonly Rung[] = [
  {
    title: 'All positive',
    mechanic:
      'With every value positive, hi × v is never below v, so hi extends on every step and the best run is the whole row; only while hi is still 1 does hi × v tie v alone, and then either key is right.',
    window: { min: 3, max: 6 },
    draw: (rng, size) => {
      const row = Array.from({ length: 4 + size + rng.int(0, 1) }, () => positive(rng));
      row[rng.int(0, row.length - 1)] = rng.pick([1, 4]);
      return row;
    },
    fits: (level, trace) =>
      level.nums.every((value) => value > 0) && kindsOf(trace).every((kind) => kind === 'extend'),
  },
  {
    title: 'One negative',
    mechanic:
      'A negative flips the order of hi and lo, so the loop swaps them first; with only positives behind it, hi × v drops below v alone, so the run restarts at v — and again on the value after it.',
    window: { min: 4, max: 8 },
    draw: (rng, size) => {
      const length = 4 + size + rng.int(0, 1);
      const row = Array.from({ length }, () => rng.int(2, 3));
      row[rng.int(2, length - 2)] = negative(rng);
      return row;
    },
    fits: (level, trace) => {
      const negatives = negativesAfterSeed(level.nums);
      if (negatives.length !== 1 || level.nums[0]! < 0) return false;
      const swapAt = trace.steps.findIndex((step) => step.kind === 'swap');
      return trace.steps[swapAt + 1]?.kind === 'restart';
    },
  },
  {
    title: 'Two negatives',
    mechanic:
      'The first negative sinks lo deep below zero; the second one swaps that deep lo into hi, and multiplying it by the negative makes the biggest product on the board.',
    window: { min: 6, max: 9 },
    draw: (rng, size) => {
      const length = 5 + size + rng.int(0, 1);
      const row = Array.from({ length }, () => positive(rng));
      const first = rng.int(1, length - 3);
      row[first] = negative(rng);
      row[rng.int(first + 1, length - 1)] = negative(rng);
      return row;
    },
    fits: (level, trace) => {
      const negatives = negativesAfterSeed(level.nums);
      if (negatives.length !== 2 || level.nums.includes(0)) return false;
      const second = trace.steps.find((step) => step.kind !== 'swap' && step.at === negatives[1]);
      return (
        second !== undefined &&
        second.kind === 'extend' &&
        second.after.best > second.before.best &&
        trace.end.bestSpan.lo < negatives[0]! + 1
      );
    },
  },
  {
    title: 'A zero resets the run',
    mechanic:
      'A zero wipes hi and lo to 0 — every run through it multiplies to nothing — so the next positive value restarts hi on its own, and the answer is built after the zero.',
    window: { min: 5, max: 9 },
    draw: (rng, size) => {
      const before = [rng.int(1, 3), negative(rng), ...(rng.int(0, 1) ? [rng.int(1, 2)] : [])];
      const after = Array.from({ length: 2 + size + rng.int(0, 1) }, () => rng.int(2, 4));
      return [...before, 0, ...after];
    },
    fits: (level, trace) => {
      const zero = level.nums.indexOf(0);
      return (
        zero >= 1 &&
        level.nums.lastIndexOf(0) === zero &&
        level.nums[zero + 1]! > 0 &&
        trace.end.bestSpan.lo > zero
      );
    },
  },
  {
    title: 'The whole row',
    mechanic:
      'Negatives and a zero in one row: swap on every negative, restart after the zero, and keep best apart from hi — the best run can end long before the row does.',
    window: { min: 8, max: 14 },
    draw: (rng, size) =>
      Array.from({ length: Math.min(9, 7 + size + rng.int(0, 2)) }, () =>
        rng.pick([-3, -2, -1, -1, 0, 1, 2, 2, 3, 3]),
      ),
    fits: (level, trace) =>
      negativesAfterSeed(level.nums).length >= 2 &&
      level.nums.indexOf(0, 1) >= 1 &&
      trace.end.best > 0,
  },
];

const REACH: readonly Rung[] = [
  {
    title: 'Stretch to the end',
    mechanic:
      'With no zero on the row, reach always runs ahead of i: stretch it whenever i + nums[i] lands further, walk when it does not, and answer once it covers the last index.',
    window: { min: 3, max: 6 },
    draw: (rng, size) => Array.from({ length: 5 + size + rng.int(0, 1) }, () => rng.int(1, 3)),
    fits: (_level, trace) => trace.end.verdict === true && count(trace, 'stretch') >= 2,
  },
  {
    title: 'The zero trap',
    mechanic:
      'Every jump before the zero lands on or before it, so reach stalls on the zero; i walks one past reach, the loop ends, and the answer is false.',
    window: { min: 3, max: 8 },
    draw: (rng, size) => {
      const length = 5 + size + rng.int(0, 1);
      const zero = rng.int(2, length - 2);
      return Array.from({ length }, (_, index) =>
        index === zero ? 0 : index < zero ? rng.int(1, Math.min(4, zero - index)) : rng.int(1, 4),
      );
    },
    fits: (level, trace) => trace.end.verdict === false && level.nums[trace.end.reach] === 0,
  },
  {
    title: 'One big jump',
    mechanic:
      'One early jump already covers the last index, so the answer is true on the spot: y returns early, and the cells after it — a zero among them — are never read.',
    window: { min: 3, max: 6 },
    draw: (rng, size) => {
      const length = 6 + Math.min(1, size + rng.int(0, 1));
      const big = rng.int(Math.max(1, length - 5), 2);
      const row = Array.from({ length }, (_, index) =>
        index < big ? rng.int(1, 2) : index === big ? 4 : rng.int(0, 2),
      );
      row[rng.int(big + 2, length - 1)] = 0;
      return row;
    },
    fits: (level, trace) =>
      trace.end.verdict === true && trace.end.i <= level.nums.length - 3 && level.nums.includes(0),
  },
  {
    title: 'A zero inside reach',
    mechanic:
      'A zero only traps you when reach stops on it: this one sits inside a reach an earlier jump already paid for, so i walks over it and the scan goes on.',
    window: { min: 5, max: 9 },
    draw: (rng, size) => {
      const length = 6 + size + rng.int(0, 2);
      return Array.from({ length }, (_, index) =>
        index === 0 ? rng.int(2, 3) : rng.pick([0, 0, 1, 1, 2, 3]),
      );
    },
    fits: (level, trace) =>
      trace.end.verdict === true &&
      trace.steps.some((step) => step.kind === 'walk' && level.nums[step.at] === 0),
  },
  {
    title: 'The long row',
    mechanic:
      'A longer row, one pass: i never steps past reach without ending the loop, reach only ever grows, and the last index is either inside it or not — O(n) time, O(1) space.',
    window: { min: 7, max: 13 },
    draw: (rng, size) =>
      Array.from({ length: 9 + size + rng.int(0, 2) }, () => rng.pick([0, 1, 1, 2, 2, 3, 4])),
    fits: (_level, trace) => count(trace, 'stretch') >= 3,
  },
];

const RUNGS: Record<CarryMode, readonly Rung[]> = {
  stock: STOCK,
  product: PRODUCT,
  reach: REACH,
};

function objectiveFor(level: CarryLevel): string {
  const n = level.nums.length;
  if (level.mode === 'stock') {
    return `Walk ${countLabel(n, 'day')} of prices once — b on a new low, s when p − minP beats best, h otherwise.`;
  }
  if (level.mode === 'product') {
    const negatives = negativesAfterSeed(level.nums).length;
    return negatives === 0
      ? `Carry hi and lo across ${countLabel(n, 'value')} — no negatives, so no swap: e for hi × v, or v to restart at v.`
      : `Carry hi and lo across ${countLabel(n, 'value')}: x on each of the ${countLabel(negatives, 'negative')}, then e for hi × v or v to restart at v.`;
  }
  return `Scan ${countLabel(n, 'jump length')} while i ≤ reach — e stretches, w walks on — then answer: y reachable, n stuck.`;
}

/** Product boards stay readable: nine values at most, no register past ±MAX_MAGNITUDE. */
function readable(level: CarryLevel, trace: Trace): boolean {
  if (level.mode !== 'product') return true;
  if (level.nums.length > 9) return false;
  return trace.steps.every(
    (step) =>
      Math.abs(step.after.hi) <= MAX_MAGNITUDE &&
      Math.abs(step.after.lo) <= MAX_MAGNITUDE &&
      Math.abs(step.after.best) <= MAX_MAGNITUDE,
  );
}

/**
 * One one-pass ladder — this problem's own row. Each rung draws candidate rows
 * until the canonical walk over one really shows the rung's mechanic; the
 * window then picks a candidate whose par matches the rung's size.
 */
export function buildCarryArcadeLevels(spec: ProblemArcadeSpec): CarryLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|carry`);
  const step = difficultyStep(spec.difficulty);
  const mode = TRACKS[spec.pluginId] ?? DEFAULT_MODE;

  return RUNGS[mode].map((rung, index) =>
    pickArcadeLevel<CarryLevel>(
      (attempt) => {
        const draft: CarryLevel = {
          id: arcadeLevelId(index),
          title: rung.title,
          objective: '',
          lesson: arcadeLesson(spec, index, rung.mechanic),
          mode,
          nums: rung.draw(rng, (attempt % 2) + step),
          par: 3,
        };
        draft.objective = objectiveFor(draft);
        const trace = traceOf(draft);
        // A row whose walk does not show this rung's mechanic is not this rung.
        if (!draft.nums.length || !trace.end.done || !rung.fits(draft, trace)) {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
        if (!readable(draft, trace)) return { ...draft, par: Number.MAX_SAFE_INTEGER };
        const run = simulateCanonical(draft);
        if (answerOf(draft, run.state) !== referenceAnswer(draft)) {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
        return { ...draft, par: run.actions };
      },
      // A harder problem plays a bigger board, so its window ends higher than
      // the Easy ladder the rung was calibrated on.
      { min: rung.window.min, max: rung.window.max + 2 * step },
      48,
    ),
  );
}
