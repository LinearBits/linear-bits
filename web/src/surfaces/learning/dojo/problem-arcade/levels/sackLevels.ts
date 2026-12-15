import {
  packedItems,
  simulateCanonical,
  type SackItem,
  type SackLevel,
  type SackMode,
} from '@/surfaces/learning/dojo/games/knapsack/engine/sack';
import { countLabel } from '@/lib/utils/plural';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  pickArcadeLevel,
  type ParWindow,
  type ProblemArcadeSpec,
} from './arcadeSpec';

/**
 * Which sweep a problem runs. The id table is authoritative; the phrase table
 * is the fallback for a problem whose recipe spells the same loop out, and
 * every phrase is a full verbatim recipe line, never a bare word.
 */
const MODE_BY_ID: Record<string, SackMode> = {
  'imp-63-0-1-knapsack': 'once',
  'imp-60-coin-change-ii': 'count',
};

const MODE_BY_PHRASE: readonly [string, SackMode][] = [
  ['sweep capacity right-to-left', 'once'],
  ['for each coin, unbounded add', 'count'],
];

export function sackModeFor(spec: ProblemArcadeSpec): SackMode {
  const byId = MODE_BY_ID[spec.pluginId];
  if (byId) return byId;
  const haystack = `${spec.pattern} ${spec.nextMove}`.toLowerCase();
  for (const [phrase, mode] of MODE_BY_PHRASE) {
    if (haystack.includes(phrase)) return mode;
  }
  return 'once';
}

const TITLES: Record<SackMode, readonly string[]> = {
  once: [
    'One row, two items',
    'Once means once',
    'Read before you write',
    'Skip the losing cells',
    'Full sack',
  ],
  count: [
    'Count the ways',
    'Coins reused',
    'Combinations, not orders',
    'Nothing to add',
    'Every way once',
  ],
};

/** Written against the rung's title and mode, rung for rung — every line is true of that sweep. */
const MECHANICS: Record<SackMode, readonly string[]> = {
  once: [
    'One row replaces the whole item-by-capacity grid because each item only ever reads the previous item’s row.',
    'Sweeping upward instead would read a cell this same item already lifted, so the item could be packed again and again — that is the unbounded answer, not the 0/1 one.',
    'A once-only item sweeps the capacity row right-to-left, so dp[w − wt] still reads the row from before this item.',
    'At every cell the sweep visits, max keeps the old sack unless packing this item on top of dp[w − wt] beats it.',
    'The rows left behind after each item are the traceback: a lifted dp[w] means that item is in the sack.',
  ],
  count: [
    'dp[0] = 1 is the one way to make nothing; each coin then adds dp[w − c] into dp[w] as it sweeps upward.',
    'Left-to-right means dp[w − c] may already include this coin — that is what lets a coin be reused any number of times.',
    'Coin-outer, amount-inner builds every way in one coin order, so a smaller coin after a larger one is never a second way.',
    'A cell whose dp[w − c] is 0 has nothing to add — skipping it is the recurrence, not a shortcut.',
    'Sweeping downward instead would count each coin at most once: subsets, not the multisets the problem asks for.',
  ],
};

/**
 * The line a rung teaches. The counting rung about coin order names a concrete
 * pair, and the pair has to come off the board the rung actually draws — a
 * fixed "2 + 3" would name a coin this level does not stock.
 */
function mechanicFor(mode: SackMode, index: number, items: readonly SackItem[]): string {
  const base = MECHANICS[mode][index]!;
  if (mode !== 'count' || index !== 2) return base;
  const [a, b] = items.map((item) => item.weight).sort((x, y) => x - y);
  if (a === undefined || b === undefined) return base;
  return `Coin-outer, amount-inner builds every way in one coin order, so ${a} + ${b} and ${b} + ${a} are one way, not two.`;
}

/**
 * Par windows, not authored pars rung for rung: the authored ladder alternates
 * modes (9, 18, 11, 24, 26 actions) while every generated ladder runs one mode
 * end to end, so these bracket the authored range and widen with the rung. They
 * are mode-specific because a counting board is intrinsically longer — a coin
 * is worth at least 2 and the amount has to be makeable two ways, so every
 * coin's sweep visits most of the row. Growth rung over rung is enforced by the
 * builder, not by the windows.
 */
const PAR_WINDOWS: Record<SackMode, readonly ParWindow[]> = {
  once: [
    { min: 6, max: 12 },
    { min: 12, max: 18 },
    { min: 14, max: 21 },
    { min: 20, max: 26 },
    { min: 24, max: 30 },
  ],
  count: [
    { min: 6, max: 15 },
    { min: 14, max: 20 },
    { min: 17, max: 24 },
    { min: 21, max: 27 },
    { min: 24, max: 30 },
  ],
};

/** Items per rung and the capacity each rung is drawn around. */
const ITEM_COUNTS = [2, 3, 3, 4, 4] as const;
const CAPACITY_BASE = [5, 6, 7, 7, 8] as const;

/**
 * Par a draft the content gates turned down is sorted under: always further
 * from the window than any real board, and ordered by how far the board itself
 * missed, so the last-resort pick is still the closest turned-down board.
 */
const REJECTED_BASE = 10_000;

/** Par a draft that cannot be run at all is sorted under: worse than any rejection. */
const UNRUNNABLE_PAR = 100_000;

/** No generated rung may ask for more keys than this. */
const PAR_CEILING = 30;

/**
 * How far a turned-down board sits from its window, plus the penalties that
 * order the last resort: a board past the ladder's ceiling loses to any board
 * under it, and a board that fails a content rule the ladder itself checks
 * (no answer to read, nothing packed, nothing skipped) loses to every board
 * that only repeats the rung before it.
 */
function rejectedMiss(actions: number, window: ParWindow, broken: boolean): number {
  const penalty = (actions > PAR_CEILING ? 100 : 0) + (broken ? 1000 : 0);
  if (actions < window.min) return penalty + window.min - actions;
  if (actions > window.max) return penalty + actions - window.max;
  return penalty;
}

/**
 * A draft carries the real length of its canonical run alongside the par
 * `pickArcadeLevel` sorts on, so a rung that had to fall back on a rejected
 * draft still ships the number of actions the board actually takes.
 */
type SackDraft = SackLevel & { realPar: number };

function weightKey(items: readonly SackItem[]): string {
  return items
    .map((item) => item.weight)
    .sort((a, b) => a - b)
    .join(',');
}

function distinctWeights(
  count: number,
  min: number,
  max: number,
  pick: (min: number, max: number) => number,
): number[] {
  const pool: number[] = [];
  for (let w = min; w <= max; w += 1) pool.push(w);
  const out: number[] = [];
  while (out.length < count && pool.length > 0) {
    const at = pick(0, pool.length - 1);
    out.push(pool[at]!);
    pool.splice(at, 1);
  }
  return out;
}

/**
 * One knapsack-sweep ladder — this problem's own sack or till.
 *
 * Par is one direction key per item plus one key per cell the item fits, so
 * the capacity is what sets the rung's length; the weights are what make the
 * sweep a string of real decisions rather than a run of writes. Each rung has
 * to beat the rung before it on length, on its weight set, and (counting) on
 * the answer it ends on, so the ladder climbs instead of repeating itself.
 */
export function buildKnapsackArcadeLevels(spec: ProblemArcadeSpec): SackLevel[] {
  const mode = sackModeFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|sack`);
  const step = difficultyStep(spec.difficulty);
  let priorWeights: string | null = null;
  let priorPar = 0;
  let priorWays = 0;
  return TITLES[mode].map((title, index) => {
    const count = ITEM_COUNTS[index]!;
    const window = PAR_WINDOWS[mode][index]!;
    const chosen = pickArcadeLevel<SackDraft>((attempt) => {
      // A harder problem gets a roomier sack, but an amount cannot grow the
      // way a capacity can: an amount is only makeable two ways while the
      // coins stay small against it, so every extra unit of amount is another
      // cell in every coin's sweep and the counting ladder grows more slowly.
      const capacity =
        CAPACITY_BASE[index]! + (mode === 'count' ? Math.min(step, 1) : step) + (attempt % 4);
      let items: SackItem[];
      if (mode === 'count') {
        // No 1-coin: after a 1 sweeps, every dp[w − c] is positive and the
        // row is nothing but writes. Coins stay small against the amount so it
        // can be made more than one way. Ascending, the way the recipe lists them.
        const largest = Math.max(count + 1, Math.floor(capacity / 2) + 2);
        const weights = distinctWeights(count, 2, largest, rng.int).sort((a, b) => a - b);
        items = weights.map((weight) => ({ weight, value: 0 }));
      } else {
        const weights = distinctWeights(count, 1, Math.max(2, capacity - 1), rng.int);
        items = weights.map((weight) => ({
          weight,
          value: rng.int(1, capacity + 2 + step * 2),
        }));
      }

      const draft: SackLevel = {
        id: arcadeLevelId(index),
        title,
        objective:
          mode === 'once'
            ? `Sweep ${countLabel(items.length, 'once-only item')} right-to-left across dp[0..${capacity}] and read the best value off dp[${capacity}].`
            : `Coins {${items.map((item) => item.weight).join(', ')}}, amount ${capacity}: the row starts from dp[0] = 1 — sweep each coin left-to-right from dp[c] and add dp[w − c].`,
        lesson: arcadeLesson(spec, index, mechanicFor(mode, index, items)),
        mode,
        capacity,
        items,
        par: 12,
      };
      let actions: number;
      let turnedDown = false;
      // The rules the ladder itself checks, kept apart from the ones that only
      // keep a rung from repeating its neighbour.
      let broken = false;
      try {
        const run = simulateCanonical(draft);
        actions = run.actions;
        // A sweep with no skip is a run of writes, and one with no write is a
        // run of skips: neither drills the decision the recurrence makes.
        if (run.skips === 0 || run.writes === 0) broken = true;
        // A rung that repeats the rung before it — same coins or sack, or no
        // longer than it was — adds keys and no new decision.
        if (weightKey(items) === priorWeights || actions <= priorPar) turnedDown = true;
        // A rung longer than the ladder's ceiling is a slog, not a level.
        if (actions > PAR_CEILING) turnedDown = true;
        if (mode === 'count') {
          // A till that reaches the amount one way (or none) has no sum to
          // read, and a rung that ends on the same count as the rung before it
          // reads as a fixed answer rather than a count.
          const ways = run.state.dp[capacity]!;
          if (ways < 2) broken = true;
          if (ways === priorWays) turnedDown = true;
        } else {
          // A sack that holds nothing never had to choose.
          const packed = packedItems(draft, run.state);
          if (packed.length === 0) broken = true;
          // Neither did one with room to spare: while every item fits at once,
          // max never turns anything down and the sweep is a run of writes.
          const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
          if (totalWeight <= capacity) turnedDown = true;
        }
      } catch {
        // An unrunnable draft has no honest length: it can only be turned down.
        return { ...draft, par: UNRUNNABLE_PAR, realPar: UNRUNNABLE_PAR };
      }
      const par =
        turnedDown || broken ? REJECTED_BASE + rejectedMiss(actions, window, broken) : actions;
      return { ...draft, par, realPar: actions };
    }, window);

    const { realPar, ...rest } = chosen;
    const level: SackLevel = { ...rest, par: realPar };
    priorWeights = weightKey(level.items);
    priorPar = level.par;
    if (mode === 'count') {
      try {
        priorWays = simulateCanonical(level).state.dp[level.capacity]!;
      } catch {
        priorWays = 0;
      }
    }
    return level;
  });
}
