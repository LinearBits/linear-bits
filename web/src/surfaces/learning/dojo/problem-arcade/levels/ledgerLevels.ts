import {
  simulateCanonical,
  type LedgerLevel,
  type LedgerQuery,
} from '@/surfaces/learning/dojo/games/prefix-sum/engine/ledger';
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
  'Open the ledger',
  'Build once, answer twice',
  'The sentinel at work',
  'One cell is still a range',
  'The full page',
];

const MECHANICS = [
  'One accumulation pass writes the whole ledger, and every range after that costs exactly two picks.',
  'The build is paid once — every further range question reuses the same ledger entries for free.',
  'P[0] = 0 is the sentinel that makes a range starting at entry 1 an ordinary subtraction.',
  'A single-cell range still obeys sum(l..r) = P[r] − P[l−1]; the identity has no small-range exception.',
  'The left pick is always P[l−1], never P[l] — the subtraction removes what sits before the range.',
];

/** Calibrated against the authored Ledger Line ladder (7, 10, 9, 9, 14 actions). */
const PAR_WINDOWS: readonly ParWindow[] = [
  { min: 6, max: 11 },
  { min: 8, max: 13 },
  { min: 7, max: 13 },
  { min: 8, max: 14 },
  { min: 11, max: 18 },
];

function anyQuery(rng: ArcadeRng, n: number): LedgerQuery {
  const l = rng.int(1, n);
  return { l, r: rng.int(l, n) };
}

/**
 * A page must never ask the identical range twice — the second answer would be
 * a free repeat, not a drill. Redraw a few times, then fall back to the first
 * unasked range so the result stays deterministic.
 */
function distinctQuery(rng: ArcadeRng, n: number, taken: readonly LedgerQuery[]): LedgerQuery {
  const isTaken = (l: number, r: number): boolean =>
    taken.some((query) => query.l === l && query.r === r);
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const candidate = anyQuery(rng, n);
    if (!isTaken(candidate.l, candidate.r)) return candidate;
  }
  for (let l = 1; l <= n; l += 1) {
    for (let r = l; r <= n; r += 1) {
      if (!isTaken(l, r)) return { l, r };
    }
  }
  return anyQuery(rng, n);
}

/** One prefix-sum ladder — this problem's own page of the ledger. */
export function buildLedgerArcadeLevels(spec: ProblemArcadeSpec): LedgerLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|ledger`);
  const step = difficultyStep(spec.difficulty);
  return TITLES.map((title, index) => {
    return pickArcadeLevel<LedgerLevel>(() => {
      const n = Math.min(8, (index === 4 ? 6 : 5) + step);
      const values = Array.from({ length: n }, () => rng.int(1, 9));
      const queries: LedgerQuery[] = [];
      if (index === 0) {
        // Strictly interior, so the sentinel and the edges wait for later levels.
        const l = rng.int(2, n - 2);
        queries.push({ l, r: rng.int(l, n - 1) });
      } else if (index === 1) {
        queries.push(anyQuery(rng, n));
        queries.push(distinctQuery(rng, n, queries));
      } else if (index === 2) {
        // The first range starts at entry 1: the P[0] sentinel does the work.
        queries.push({ l: 1, r: rng.int(2, n) });
        queries.push(distinctQuery(rng, n, queries));
      } else if (index === 3) {
        const cell = rng.int(2, n);
        let other = rng.int(1, n);
        if (other === cell) other = (other % n) + 1;
        queries.push({ l: cell, r: cell }, { l: other, r: other });
      } else {
        queries.push(anyQuery(rng, n));
        queries.push(distinctQuery(rng, n, queries));
        queries.push(distinctQuery(rng, n, queries));
      }
      const draft: LedgerLevel = {
        id: arcadeLevelId(index),
        title,
        objective: `Run the pass over ${countLabel(n, 'value')}, then settle ${countLabel(
          queries.length,
          'range',
        )} with two picks each.`,
        lesson: arcadeLesson(spec, index, MECHANICS[index]!),
        values,
        queries,
        par: 12,
      };
      try {
        return { ...draft, par: simulateCanonical(draft).actions };
      } catch {
        // A generated query the canonical run cannot settle is not a level.
        return { ...draft, par: Number.MAX_SAFE_INTEGER };
      }
    }, PAR_WINDOWS[index]!);
  });
}
