import {
  rankPhrase,
  simulateCanonical,
  type CanonicalRun,
  type PivotLevel,
  type PivotSide,
} from '@/surfaces/learning/dojo/games/quickselect/engine/pivot';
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

const TITLES = [
  'The lucky marker',
  'Walk the short end',
  'Walk the long end',
  'Two descents',
  'The long yard',
];

const MECHANICS = [
  'One trip around the marker parks it in the slot a fully sorted yard would give it — on this rung that slot is the rank you are after, so the first marker ends the hunt and no end is ever walked.',
  'A wanted rank below the parked marker means the whole long end is already too long to hold the answer.',
  'A wanted rank above the parked marker means every wagon on the short end is already too short to matter.',
  'Each descent parks a marker and deletes a whole end, so the stretch still worth walking keeps shrinking.',
  'Sorting would price every wagon in the yard; walking one end only ever prices the wagons still in play.',
];

/**
 * What each rung is supposed to teach. `partitions` is the mode MECHANICS[i]
 * is written against and the rank search always hits it exactly. `side` is the
 * end the walk should take first — a preference, because a yard whose first
 * marker parks against an edge has no rank that goes the other way — which is
 * why no mechanic line claims a direction about the level in front of you.
 */
const LAWS: readonly { partitions: number; side: PivotSide }[] = [
  { partitions: 1, side: 'settle' },
  { partitions: 2, side: 'left' },
  { partitions: 2, side: 'right' },
  { partitions: 3, side: 'left' },
  { partitions: 3, side: 'right' },
];

/** Wagons per rung before difficulty widens the yard; never more than ten. */
const SIZES = [6, 6, 7, 7, 8];

/**
 * Three parked markers over at most ten wagons costs at most 11 + 10 + 9 = 30
 * actions, and the shortest yard here costs 7 — so capping descents is what
 * keeps every generated par inside the [3, 30] the ladder allows.
 */
const MAX_PARTITIONS = 3;

/** Calibrated against the authored Pivot Yard ladder (8, 12, 14, 16, 22). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 11 },
  { min: 9, max: 15 },
  { min: 10, max: 17 },
  { min: 12, max: 21 },
  { min: 14, max: 28 },
];

/** Distinct wagon lengths, spread out enough to read at a glance. */
const LENGTHS = [
  2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17, 18, 20, 21, 23, 24, 26, 27, 29, 31, 33, 35, 36, 38, 41, 44,
];

/**
 * This yard runs Lomuto and nothing else: `place` reads the marker's rank
 * straight off the slot the short end stopped at, which is exactly the
 * final-position guarantee Hoare's two-pointer scheme does not give. A problem
 * brief may still name a different scheme — "Quickselect (Hoare partition)" —
 * so drop that name before the line reaches a rung. The pattern survives; only
 * the scheme this board cannot run goes.
 */
const SCHEME_ASIDE = /\s*\([^()]*\b(?:hoare|median[\s-]of[\s-]medians|introselect)\b[^()]*\)/gi;
const SCHEME_ADJECTIVE = /\b(?:hoare|median[\s-]of[\s-]medians|introselect)[\s-]+(?=partition)/gi;

function withoutForeignScheme(text: string): string {
  return text
    .replace(SCHEME_ASIDE, '')
    .replace(SCHEME_ADJECTIVE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function ranks(size: number): number[] {
  return Array.from({ length: size }, (_, index) => index + 1);
}

function parMiss(par: number, window: ParWindow): number {
  if (par < window.min) return window.min - par;
  if (par > window.max) return par - window.max;
  return 0;
}

function runOrNull(level: PivotLevel): CanonicalRun | null {
  try {
    return simulateCanonical(level);
  } catch {
    // A rank the canonical walk cannot settle is not a level.
    return null;
  }
}

/** One shunting-yard ladder — this problem's own wagons and its own ranks. */
export function buildPivotArcadeLevels(spec: ProblemArcadeSpec): PivotLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|pivot`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    const law = LAWS[index]!;
    const window = PAR_WINDOWS[index]!;
    const size = SIZES[index]! + step;
    return pickArcadeLevel<PivotLevel>(() => {
      const values = rng.shuffle(LENGTHS).slice(0, size);
      const lesson = withoutForeignScheme(arcadeLesson(spec, index, MECHANICS[index]!));

      // The yard is drawn first; the rank is then chosen so the walk teaches
      // what this rung says it teaches — the right number of descents, into the
      // right end — and never more descents than the par ceiling allows.
      let best: { k: number; run: CanonicalRun } | null = null;
      let bestScore = Number.POSITIVE_INFINITY;
      for (const k of rng.shuffle(ranks(size))) {
        const run = runOrNull({
          id: arcadeLevelId(index),
          title,
          objective: '',
          lesson,
          values,
          k,
          par: 0,
        });
        if (!run || run.state.partitions > MAX_PARTITIONS) continue;
        const score =
          Math.abs(run.state.partitions - law.partitions) * 100 +
          (run.sides[0] === law.side ? 0 : 40) +
          parMiss(run.actions, window);
        if (score < bestScore) {
          best = { k, run };
          bestScore = score;
        }
      }

      const k = best?.k ?? 1;
      const partitions = best?.run.state.partitions ?? 0;
      // Rank counts up from the short end, but the problems that route here ask
      // for a k-th LARGEST — so the objective that sits beside the problem's own
      // wording names the rank from both ends and the two can be reconciled.
      const draft: PivotLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Find rank ${k} among ${countLabel(values.length, 'wagon')} — ${rankPhrase({ values, k })}. The canonical run parks ${countLabel(partitions, 'marker')}.`,
        lesson,
        values,
        k,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, window);
  });
}
