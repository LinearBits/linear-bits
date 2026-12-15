import {
  expectedAnswers,
  simulateCanonical,
  type ChooseLevel,
  type ChooseMode,
} from '@/surfaces/learning/dojo/games/take-skip/engine/choose';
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
 * Which record rule a problem's own recipe runs. Keyed on the problem first;
 * the phrase table only reads a full pattern line, never a bare word, so a
 * problem that merely mentions a subset somewhere does not land here.
 */
const MODE_BY_PLUGIN: Readonly<Record<string, ChooseMode>> = {
  'imp-26-subsets': 'subsets',
  'imp-27-combinations': 'choose',
  'imp-29-combination-sum-ii': 'budget',
};

const MODE_BY_PATTERN: readonly { phrase: string; mode: ChooseMode }[] = [
  { phrase: 'subsets via start-index recursion', mode: 'subsets' },
  { phrase: 'combinations 1..n choose k', mode: 'choose' },
  { phrase: 'combination sum without reuse, skip duplicates', mode: 'budget' },
];

export function chooseModeFor(spec: ProblemArcadeSpec): ChooseMode {
  const byPlugin = MODE_BY_PLUGIN[spec.pluginId];
  if (byPlugin) return byPlugin;
  const pattern = spec.pattern.toLowerCase();
  return MODE_BY_PATTERN.find((row) => pattern.includes(row.phrase))?.mode ?? 'subsets';
}

interface ModeLadder {
  titles: readonly string[];
  /** Written rung for rung against the boards built for that rung below. */
  mechanics: readonly string[];
  /**
   * Fitted to the boards each rung can actually draw, which is a shorter ladder
   * than the authored Choice Ledger one (10, 22, 25, 25, 26 actions): a generated
   * rung 1 is a warm-up and deliberately sits below that floor, and no rung may
   * pass the 30-action ceiling every generated arcade board shares.
   */
  windows: readonly ParWindow[];
}

const LADDERS: Readonly<Record<ChooseMode, ModeLadder>> = {
  subsets: {
    titles: [
      'One item, two subsets',
      'Four subsets',
      'Four subsets, new values',
      'Eight subsets',
      'Eight subsets, new values',
    ],
    mechanics: [
      'Every call records its path before it branches, so even the empty set is written down.',
      'Taking an item moves the start index past it; the next call can only add later items.',
      'Popping an item puts the pointer one past it — that is the loop moving on, not a skip key.',
      'With no prune rule, the walk has exactly 2^n nodes and each node is one subset.',
      'Depth-first in index order, every subset is recorded exactly once and in a fixed order.',
    ],
    windows: [
      { min: 3, max: 6 },
      { min: 8, max: 12 },
      { min: 8, max: 12 },
      { min: 18, max: 26 },
      { min: 18, max: 26 },
    ],
  },
  choose: {
    // Placeholders only: a choose rung is renamed for the (n, k) shape it draws,
    // so these strings set the rung count and never reach a player. See chooseTitle.
    titles: ['Fill every slot', 'Two from three', 'The early break', 'Deep paths', 'Wide paths'],
    mechanics: [
      'Record only when the path is k long; a shorter path is a prefix, not an answer.',
      'The start index keeps every path increasing, so no combination is built twice in a different order.',
      'A start that leaves fewer than k - len items behind can never fill the path: the loop breaks there.',
      'A full path is closed: record it, then pop, because no further take could keep it k long.',
      'The walk visits every increasing prefix at most once, so it records exactly C(n, k) answers.',
    ],
    windows: [
      { min: 5, max: 10 },
      { min: 12, max: 16 },
      { min: 14, max: 20 },
      { min: 22, max: 28 },
      { min: 22, max: 28 },
    ],
  },
  budget: {
    titles: [
      'Spend it exactly',
      'Four coins, one target',
      'Twins in the till',
      'A bigger till',
      'Two pairs of twins',
    ],
    mechanics: [
      'Sort first: then an item over the remaining target ends the loop, since nothing after it is smaller.',
      'The path is recorded the moment its remainder reaches zero, and that node takes nothing more.',
      'From one node, a value equal to the one just tried is skipped — the same combination would be recorded twice.',
      'The duplicate skip costs one slot, not the tail: a larger value after the twin may still fit the budget.',
      'Over-budget breaks, duplicates continue, zero records: three rules on one start-index walk.',
    ],
    windows: [
      { min: 8, max: 14 },
      { min: 10, max: 18 },
      { min: 14, max: 22 },
      { min: 17, max: 26 },
      { min: 20, max: 30 },
    ],
  },
};

/**
 * Subsets rungs: how many distinct items each walks. A subsets par is fixed by
 * the size alone (3 * 2^n - 2), and n = 4 would already cost 46 actions, past
 * the 30 every generated board is held to — so the ladder tops out at three
 * items and two rungs repeat a size with fresh values.
 */
const SUBSET_SIZES = [1, 2, 2, 3, 3] as const;

/**
 * Choose rungs: the (n, k) shapes whose canonical run sits in that rung's window.
 *
 * k is never 1: with a path one long, `items.length - index < k - path.length`
 * is false at every index, so the "too few items left" break can never fire and
 * every objective, rule strip and mechanic that names it would be a lie. Rung 2
 * carries the "paths stay increasing" mechanic, so it is pinned to a shape whose
 * answers are longer than one item and more than one in number.
 */
const CHOOSE_SHAPES: readonly (readonly [number, number][])[] = [
  [
    [2, 2],
    [3, 3],
  ],
  [[3, 2]],
  [
    [5, 5],
    [6, 6],
  ],
  [[4, 3]],
  [[4, 2]],
];

/** Budget rungs: how many items, and how many of them are duplicated pairs. */
const BUDGET_SHAPES: readonly { size: number; twins: number }[] = [
  { size: 3, twins: 0 },
  { size: 4, twins: 0 },
  { size: 4, twins: 1 },
  { size: 4, twins: 1 },
  { size: 5, twins: 2 },
];

function distinctValues(rng: ArcadeRng, count: number, low: number, high: number): number[] {
  const pool = Array.from({ length: high - low + 1 }, (_, index) => low + index);
  return rng.shuffle(pool).slice(0, count);
}

function budgetItems(
  rng: ArcadeRng,
  shape: { size: number; twins: number },
  step: number,
): number[] {
  const distinct = distinctValues(rng, shape.size - shape.twins, 1, 4 + step + shape.size).sort(
    (a, b) => a - b,
  );
  // Never twin the largest value: the duplicate skip is a one-slot skip, not a
  // break, and that is only visible when a bigger coin still follows the twin.
  const twinnable = distinct.length > 1 ? distinct.slice(0, -1) : distinct;
  const twinned = rng.shuffle(twinnable).slice(0, shape.twins);
  return [...distinct, ...twinned].sort((a, b) => a - b);
}

/** Every sum these sorted items can reach, with how many distinct combinations reach it. */
function reachableTargets(items: readonly number[]): { sum: number; answers: number }[] {
  const bySum = new Map<number, Set<string>>();
  for (let mask = 1; mask < 1 << items.length; mask += 1) {
    const picked: number[] = [];
    for (let index = 0; index < items.length; index += 1) {
      if (mask & (1 << index)) picked.push(items[index]!);
    }
    const sum = picked.reduce((a, b) => a + b, 0);
    // Items are sorted, so the joined values are the multiset the recipe records:
    // two masks over a twinned pair collapse to one answer, exactly as the skip does.
    const seen = bySum.get(sum) ?? new Set<string>();
    seen.add(picked.join(','));
    bySum.set(sum, seen);
  }
  return [...bySum]
    .map(([sum, seen]) => ({ sum, answers: seen.size }))
    .sort((a, b) => a.sum - b.sum);
}

/**
 * A target some real subset reaches, so the ledger is never bound to stay empty —
 * and, whenever these items admit one, a target two different combinations reach,
 * so the board of a "find each unique combination" problem has a ledger worth
 * reading and the duplicate skip has a repeat to prevent.
 */
function budgetTarget(rng: ArcadeRng, items: readonly number[]): number {
  const targets = reachableTargets(items);
  const rich = targets.filter((target) => target.answers >= 2);
  return rng.pick(rich.length > 0 ? rich : targets).sum;
}

/** Can any target on these coins be reached two different ways? */
function hasRichTarget(items: readonly number[]): boolean {
  return reachableTargets(items).some((target) => target.answers >= 2);
}

/**
 * Coins whose ledger can hold more than one row. The problem asks for EACH
 * unique combination, so a board with a single answer drills the prune and
 * hides the point; redraw the coins (from the same stream, so the board is
 * still this problem's own) until some target admits two combinations.
 */
function budgetDraw(
  rng: ArcadeRng,
  shape: { size: number; twins: number },
  step: number,
): number[] {
  let items = budgetItems(rng, shape, step);
  for (let tries = 0; tries < 12 && !hasRichTarget(items); tries += 1) {
    items = budgetItems(rng, shape, step);
  }
  return items;
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'] as const;

/** A choose rung is named for the shape it actually drew, never the ladder's guess. */
function chooseTitle(n: number, k: number): string {
  const word = (value: number): string => WORDS[value] ?? String(value);
  const title = `${word(n)} choose ${word(k)}`;
  return title.charAt(0).toUpperCase() + title.slice(1);
}

function objectiveFor(
  mode: ChooseMode,
  items: readonly number[],
  k: number,
  target: number,
): string {
  if (mode === 'subsets') {
    return `Walk all ${countLabel(2 ** items.length, 'subset')} of ${items.join(', ')}: record on entry, take, pop.`;
  }
  if (mode === 'choose') {
    // With k = 1 no start ever leaves too few items behind, so the break clause
    // would name a rule the board cannot run.
    const breaks = k > 1;
    return `Record every way to choose ${k} of 1..${items.length}${breaks ? '; break when too few items remain' : ', one item at a time'}.`;
  }
  const twins = new Set(items).size < items.length;
  return `Sorted coins ${items.join(', ')}, target ${target}: record at zero, ${twins ? 'skip twins, ' : ''}break when over.`;
}

/**
 * One start-index ladder — this problem's own record rule on its own items.
 *
 * Subsets have no prune, so their size is what sets the par (3 * 2^n - 2);
 * combinations are pinned to the (n, k) shapes whose walk fits a level; budget
 * boards draw sorted coins with the duplicate pairs each rung is named for.
 */
export function buildTakeSkipArcadeLevels(spec: ProblemArcadeSpec): ChooseLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|choose`);
  const step = difficultyStep(spec.difficulty);
  const mode = chooseModeFor(spec);
  const ladder = LADDERS[mode];
  return ladder.titles.map((title, index) =>
    pickArcadeLevel<ChooseLevel>(() => {
      let items: number[];
      let k = 0;
      let target = 0;
      if (mode === 'subsets') {
        const size = SUBSET_SIZES[index]!;
        items = distinctValues(rng, size, 1, 6 + step * 3);
      } else if (mode === 'choose') {
        const [n, want] = rng.pick(CHOOSE_SHAPES[index]!);
        items = Array.from({ length: n }, (_, at) => at + 1);
        k = want;
      } else {
        items = budgetDraw(rng, BUDGET_SHAPES[index]!, step);
        target = budgetTarget(rng, items);
      }
      const draft: ChooseLevel = {
        id: arcadeLevelId(index),
        title: mode === 'choose' ? chooseTitle(items.length, k) : title,
        objective: objectiveFor(mode, items, k, target),
        lesson: arcadeLesson(spec, index, ladder.mechanics[index]!),
        mode,
        items,
        ...(mode === 'choose' ? { k } : {}),
        ...(mode === 'budget' ? { target } : {}),
        par: 12,
      };
      try {
        const run = simulateCanonical(draft);
        // A budget board whose walk records nothing teaches the prune but not
        // the answer; the picker treats it as a miss so a live target wins.
        if (mode === 'budget' && expectedAnswers(draft).length === 0) {
          return { ...draft, par: Number.MAX_SAFE_INTEGER };
        }
        return { ...draft, par: run.actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, ladder.windows[index]!),
  );
}
