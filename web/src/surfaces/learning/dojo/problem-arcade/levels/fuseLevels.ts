import {
  fuses,
  isStartSorted,
  overlaps,
  reachOf,
  referenceTray,
  simulateCanonical,
  sweepOrder,
  type FuseInterval,
  type FuseLevel,
  type FuseMode,
} from '@/surfaces/learning/dojo/games/interval-merge/engine/fuse';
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
 * Which law a problem's sweep runs. Keyed on the problem id first, then on the
 * full authored pattern phrase — never a bare word — so every listed problem
 * lands on the loop that IS its recipe, and an unlisted one fails loudly.
 */
const MODE_BY_PLUGIN: Record<string, FuseMode> = {
  'prep-intervals-merge-intervals': 'merge',
  'prep-intervals-count-intervals-range': 'coverage',
  'prep-intervals-insert-interval': 'insert',
};

const MODE_BY_PATTERN: Record<string, FuseMode> = {
  'sort-by-start interval sweep + merge': 'merge',
  'sort + merge coverage': 'coverage',
  'three-segment interval insert': 'insert',
};

export function fuseModeFor(spec: ProblemArcadeSpec): FuseMode {
  const byId = MODE_BY_PLUGIN[spec.pluginId];
  if (byId) return byId;
  const byPattern = MODE_BY_PATTERN[spec.pattern.trim().toLowerCase()];
  if (byPattern) return byPattern;
  throw new Error(`fuse arcade: no sweep law for ${spec.pluginId} (${spec.pattern})`);
}

const TITLES: Record<FuseMode, readonly string[]> = {
  merge: ['Extend or emit', 'Sort by start', 'The max rule', 'Touching ends', 'The full sweep'],
  coverage: [
    'Fuse and tally',
    'Sort, then tally',
    'The max rule',
    'End plus one',
    'The full count',
  ],
  insert: [
    'One overlapper',
    'Absorb a run',
    'Nothing to absorb',
    'Widen both ends',
    'The full insert',
  ],
};

/** Aligned rung for rung with TITLES above and RUNGS below: what each rung of each law drills. */
const MECHANICS: Record<FuseMode, readonly string[]> = {
  merge: [
    'Sorted by start, each bar asks one question: does it begin at or inside the open end?',
    'Sort by start first — an unsorted row lets a bar arrive after the group it belongs to was stamped.',
    'Extending sets the open end to max(open end, next end), never to the next end alone.',
    'A bar that begins exactly at the open end still fuses: the merge test is <=, not <.',
    'One pass over a start-sorted row, extend or emit at every bar, stamps every merged group once.',
  ],
  coverage: [
    'Integer ranges fuse when the next start is at most open end + 1; each stamped group adds end - start + 1.',
    'Sort by start first, then sweep: the count is only right when the groups are.',
    'Extending keeps the larger end, so a range that sits inside the open one adds nothing.',
    'Ranges ending at 5 and starting at 6 leave no hole — that is why the fuse test allows end + 1.',
    'Sort, sweep, tally each closed group as it closes: one pass counts the whole union.',
  ],
  insert: [
    'The row is sorted and disjoint already: bars ending before the new one are copied straight through.',
    'Every bar that overlaps the new interval is absorbed into it, one after another.',
    'A new interval that overlaps nothing is still stamped in its gap, between copy-before and copy-after.',
    'Absorbing widens both ends: the first overlapper can start before the new interval does.',
    'Copy before, absorb the overlappers, stamp once, copy the rest — one pass, three segments.',
  ],
};

/** Rung sizes (before the difficulty step) and whether the row arrives sorted. */
const RUNGS: Record<FuseMode, readonly { size: number; sorted: boolean }[]> = {
  merge: [
    { size: 4, sorted: true },
    { size: 4, sorted: false },
    { size: 5, sorted: false },
    { size: 5, sorted: false },
    { size: 6, sorted: false },
  ],
  coverage: [
    { size: 3, sorted: true },
    { size: 4, sorted: false },
    { size: 4, sorted: false },
    { size: 5, sorted: false },
    { size: 5, sorted: false },
  ],
  insert: [
    { size: 3, sorted: true },
    { size: 4, sorted: true },
    { size: 4, sorted: true },
    { size: 5, sorted: true },
    { size: 6, sorted: true },
  ],
};

/**
 * Calibrated against the authored Fuse Line ladder (4, 8, 10, 13, 8 actions):
 * a sorted sweep costs one key per bar, a jumbled one two, coverage adds one
 * tally per group, and an insert costs one key per bar plus the stamp.
 */
const PAR_WINDOWS: Record<FuseMode, readonly ParWindow[]> = {
  merge: [
    { min: 3, max: 7 },
    { min: 6, max: 12 },
    { min: 8, max: 14 },
    { min: 8, max: 16 },
    { min: 10, max: 18 },
  ],
  coverage: [
    { min: 4, max: 9 },
    { min: 8, max: 14 },
    { min: 8, max: 16 },
    { min: 10, max: 18 },
    { min: 10, max: 20 },
  ],
  insert: [
    { min: 3, max: 6 },
    { min: 4, max: 8 },
    { min: 4, max: 8 },
    { min: 5, max: 9 },
    { min: 6, max: 11 },
  ],
};

/** Digit keys place bars during the sort, so a jumbled row never exceeds nine bars. */
const MAX_BARS = 9;

const iv = (start: number, end: number): FuseInterval => ({ start, end });

/**
 * A start-sorted row with distinct starts, mixing overlaps and gaps. `reach` is
 * the mode's fuse slack, so "touching" is drawn relative to the law in play.
 */
function drawSweepRow(rng: ArcadeRng, size: number, step: number, reach: number): FuseInterval[] {
  const row: FuseInterval[] = [];
  let start = rng.int(0, 2);
  for (let index = 0; index < size; index += 1) {
    const end = start + rng.int(1, 3 + step);
    row.push(iv(start, end));
    // Overlap, touch, or leave a gap — each about as often as the others.
    const roll = rng.int(0, 2);
    start =
      roll === 0
        ? start + rng.int(1, Math.max(1, end - start))
        : roll === 1
          ? end + reach
          : end + reach + rng.int(1, 2 + step);
  }
  return row;
}

/**
 * Rung 3's teaching case: one bar sits wholly inside the one before it. Starts
 * are distinct and increasing, so nudging this bar to host.start + 1 keeps the
 * row start-sorted; only the host's end may need room for it.
 *
 * The planted bar must end STRICTLY before the host does: a contained bar that
 * ends exactly where its host ends is the one containment `max` cannot see, so
 * `open.end = next.end` would still finish the board and the rung would drill
 * nothing. `host.end - 1 >= host.start + 1 === start` after the width guard.
 */
function plantContained(rng: ArcadeRng, row: FuseInterval[]): void {
  const at = rng.int(1, row.length - 1);
  const host = row[at - 1]!;
  if (host.end - host.start < 2) host.end = host.start + 2;
  const start = host.start + 1;
  row[at] = iv(start, rng.int(start, host.end - 1));
}

/**
 * Whether the sweep ever meets a bar that fuses on while ending inside the open
 * one — the only case where `max(open.end, next.end)` differs from `next.end`.
 * Rung 3 claims that case; this is what proves the board contains it.
 */
function maxRuleBites(intervals: readonly FuseInterval[], mode: FuseMode): boolean {
  const sorted = sweepOrder(intervals).map((index) => intervals[index]!);
  let open: FuseInterval | null = null;
  for (const bar of sorted) {
    if (open !== null && fuses(mode, open, bar)) {
      if (bar.end < open.end) return true;
      open = { start: open.start, end: Math.max(open.end, bar.end) };
    } else {
      open = { ...bar };
    }
  }
  return false;
}

/**
 * Whether the sweep ever judges a bar that begins exactly where this law stops
 * reaching — `open.end` for merge, `open.end + 1` for integer coverage. Rung 4
 * plants such a pair, but a wider open end can swallow the boundary before the
 * sweep gets there, so the board is only honest when the case survives.
 */
function touchingBites(intervals: readonly FuseInterval[], mode: FuseMode): boolean {
  const reach = reachOf(mode);
  const sorted = sweepOrder(intervals).map((index) => intervals[index]!);
  let open: FuseInterval | null = null;
  for (const bar of sorted) {
    if (open === null) {
      open = { ...bar };
      continue;
    }
    if (bar.start === open.end + reach) return true;
    open = fuses(mode, open, bar)
      ? { start: open.start, end: Math.max(open.end, bar.end) }
      : { ...bar };
  }
  return false;
}

/**
 * A merge or coverage rung that promises a teaching case must contain it.
 * Rung 1 opens the ladder, so it has to pose the question in both directions —
 * at least one fuse and at least one hole; rung 3 names a contained bar, rung 4
 * a pair that touches at the edge of the law, and rung 5 several groups.
 */
function sweepHonest(
  index: number,
  intervals: readonly FuseInterval[],
  mode: FuseMode,
  groups: number,
  size: number,
): boolean {
  if (index === 0) return groups >= 2 && groups < size;
  if (index === 2) return maxRuleBites(intervals, mode);
  if (index === 3) return touchingBites(intervals, mode);
  if (index === 4) return groups >= 2 && groups < size;
  return true;
}

/** Insert: how many bars fall in each of the three segments of the one pass. */
function insertSegments(
  intervals: readonly FuseInterval[],
  fresh: FuseInterval,
): { before: number; absorbed: number; after: number } {
  const before = intervals.filter((bar) => bar.end < fresh.start).length;
  const after = intervals.filter((bar) => bar.start > fresh.end).length;
  return { before, absorbed: intervals.length - before - after, after };
}

/** The objective names the phases this board actually has, never a fixed four. */
function insertObjective(
  intervals: readonly FuseInterval[],
  fresh: FuseInterval,
  size: number,
): string {
  const { before, absorbed, after } = insertSegments(intervals, fresh);
  const steps = [
    before > 0 ? `copy ${countLabel(before, 'bar')} through` : null,
    absorbed > 0 ? `absorb ${countLabel(absorbed, 'overlapper')}` : 'nothing to absorb',
    'stamp it',
    after > 0 ? (after === 1 ? 'copy the last bar' : `copy the last ${after} bars`) : null,
  ].filter((step): step is string => step !== null);
  return `Carry [${fresh.start}, ${fresh.end}] through ${countLabel(size, 'sorted bar')}: ${steps.join(', ')}.`;
}

/** Rung 4's teaching case: one bar begins exactly where the fuse law stops reaching. */
function plantTouching(rng: ArcadeRng, row: FuseInterval[], reach: number): void {
  const at = rng.int(1, row.length - 1);
  const prev = row[at - 1]!;
  const width = row[at]!.end - row[at]!.start;
  const start = prev.end + reach;
  const shift = start - row[at]!.start;
  for (let index = at; index < row.length; index += 1) {
    row[index] = iv(row[index]!.start + shift, row[index]!.end + shift);
  }
  row[at] = iv(start, start + width);
}

function jumble(rng: ArcadeRng, row: readonly FuseInterval[]): FuseInterval[] {
  let jumbled = rng.shuffle(row);
  for (let guard = 0; guard < 8 && isStartSorted(jumbled); guard += 1) {
    jumbled = rng.shuffle(row);
  }
  if (isStartSorted(jumbled) && jumbled.length > 1) {
    jumbled = [jumbled[jumbled.length - 1]!, ...jumbled.slice(0, -1)];
  }
  return jumbled;
}

/** A sorted, pairwise-disjoint row: the precondition Insert Interval is given. */
function drawDisjointRow(rng: ArcadeRng, size: number, step: number, gap: number): FuseInterval[] {
  const row: FuseInterval[] = [];
  let start = rng.int(0, 2);
  for (let index = 0; index < size; index += 1) {
    const end = start + rng.int(1, 2 + step);
    row.push(iv(start, end));
    start = end + rng.int(gap, gap + 2);
  }
  return row;
}

/**
 * The new interval, drawn to overlap exactly the bars from `first` to `last`:
 * it starts after the bar before `first` ends, no later than `first` ends, and
 * ends no earlier than `last` starts, before the bar after `last` begins.
 */
function drawFresh(
  rng: ArcadeRng,
  row: readonly FuseInterval[],
  first: number,
  last: number,
  strictlyInside: boolean,
): FuseInterval {
  const before = row[first - 1];
  const after = row[last + 1];
  const lowest = strictlyInside ? row[first]!.start + 1 : before ? before.end + 1 : 0;
  const start = rng.int(Math.max(lowest, before ? before.end + 1 : 0), row[first]!.end);
  const highest = strictlyInside
    ? row[last]!.end - 1
    : after
      ? after.start - 1
      : row[last]!.end + 2;
  const end = rng.int(Math.max(start, row[last]!.start), Math.max(highest, row[last]!.start));
  return iv(start, end);
}

/** A new interval that overlaps nothing: in a gap, before the row, or after it. */
function drawLoneFresh(rng: ArcadeRng, row: readonly FuseInterval[]): FuseInterval {
  const slot = rng.int(0, row.length);
  const floor = slot === 0 ? 0 : row[slot - 1]!.end + 1;
  const ceiling = slot === row.length ? row[row.length - 1]!.end + 4 : row[slot]!.start - 1;
  const start = rng.int(floor, Math.max(floor, ceiling - 1));
  return iv(start, rng.int(start, Math.max(start, ceiling)));
}

/**
 * A rung that promises a teaching case must contain it, or the lesson lies.
 * Rung 1 names copy-through, rung 3 names a lone interval in a gap, rung 4 names
 * an overlapper that widens BOTH ends, and rung 5 names all three segments.
 */
function insertHonest(
  index: number,
  intervals: readonly FuseInterval[],
  fresh: FuseInterval,
  groups: number,
  size: number,
): boolean {
  const { before, absorbed, after } = insertSegments(intervals, fresh);
  if (index === 0) return before > 0 && absorbed > 0;
  if (index === 2) return groups === size + 1;
  if (index === 3) {
    const touched = intervals.filter((bar) => overlaps(bar, fresh));
    const first = touched[0];
    const last = touched[touched.length - 1];
    return first !== undefined && first.start < fresh.start && last!.end > fresh.end;
  }
  if (index === 4) return before > 0 && absorbed > 0 && after > 0;
  return true;
}

/**
 * One interval-sweep ladder — this problem's own row of bars.
 *
 * The three laws share a board and a key set; what a problem's ladder drills is
 * the law its recipe states. Sizes step with difficulty and every rung plants
 * the case its lesson names (a contained bar, a touching pair, an overlapper
 * that starts early), so the lesson line is true of the board under it.
 */
export function buildIntervalMergeArcadeLevels(spec: ProblemArcadeSpec): FuseLevel[] {
  const mode = fuseModeFor(spec);
  const rng = arcadeRng(`${spec.pluginId}|fuse`);
  const step = difficultyStep(spec.difficulty);
  const reach = mode === 'coverage' ? 1 : 0;

  return RUNGS[mode].map((rung, index) => {
    const size = Math.min(MAX_BARS, rung.size + step);
    return pickArcadeLevel<FuseLevel>(() => {
      let intervals: FuseInterval[];
      let fresh: FuseInterval | undefined;

      if (mode === 'insert') {
        const gap = index === 2 ? 3 : 1;
        intervals = drawDisjointRow(rng, size, step, gap);
        if (index === 0) {
          // Never the first bar: the rung teaches copy-through, so at least one
          // bar has to end before the new interval begins.
          const at = rng.int(1, size - 1);
          fresh = drawFresh(rng, intervals, at, at, false);
        } else if (index === 2) {
          fresh = drawLoneFresh(rng, intervals);
        } else if (index === 3) {
          const first = rng.int(0, size - 2);
          const last = rng.int(first + 1, size - 1);
          // Starts strictly after the first overlapper starts, so absorbing must
          // lower the start — and ends before the last one ends, so it must raise the end.
          fresh = drawFresh(rng, intervals, first, last, true);
        } else {
          // The capstone promises all three segments, so leave a bar standing on
          // each side of the run the new interval swallows.
          const first = index === 4 ? rng.int(1, size - 3) : rng.int(0, size - 2);
          const last = rng.int(first + 1, index === 4 ? size - 2 : size - 1);
          fresh = drawFresh(rng, intervals, first, last, false);
        }
      } else {
        const sorted = drawSweepRow(rng, size, step, reach);
        if (index === 2) plantContained(rng, sorted);
        if (index === 3) plantTouching(rng, sorted, reach);
        intervals = rung.sorted ? sorted : jumble(rng, sorted);
      }

      const groups = referenceTray({
        id: 'draft',
        title: '',
        objective: '',
        lesson: '',
        mode,
        intervals,
        sorted: rung.sorted,
        fresh,
        par: 0,
      }).length;

      const draft: FuseLevel = {
        id: arcadeLevelId(index),
        title: TITLES[mode][index]!,
        objective:
          mode === 'insert'
            ? insertObjective(intervals, fresh!, size)
            : mode === 'coverage'
              ? `${rung.sorted ? 'Sweep' : 'Sort, then sweep'} ${countLabel(size, 'integer range')} into ${countLabel(groups, 'group')} and tally each one.`
              : `${rung.sorted ? 'Sweep' : 'Sort, then sweep'} ${countLabel(size, 'bar')} into ${countLabel(groups, 'merged group')}.`,
        lesson: arcadeLesson(spec, index, MECHANICS[mode][index]!),
        mode,
        intervals,
        sorted: rung.sorted,
        fresh,
        par: 3,
      };
      const honest =
        mode === 'insert'
          ? insertHonest(index, intervals, fresh!, groups, size)
          : sweepHonest(index, intervals, mode, groups, size);
      if (!honest) return { ...draft, par: Number.MAX_SAFE_INTEGER };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[mode][index]!);
  });
}
