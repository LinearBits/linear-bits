import { type ForgeLevel } from '@/surfaces/learning/dojo/games/dp-coins/engine/forge';
import {
  arcadeLesson,
  arcadeLevelId,
  arcadeRng,
  difficultyStep,
  type ProblemArcadeSpec,
} from './arcadeSpec';

const TITLES = ['First table', 'Corner shop', 'Gaps in the till', 'Forge ahead', 'Boss forge'];

const MECHANICS = [
  'Every cell asks each coin what the past already proved: dp[i] = 1 + dp[i − c].',
  'Greedy guesses; the table knows — a big answer is forged from solved subproblems.',
  'Impossible amounts are answers too: stamp ∞ when no coin reaches a solved cell.',
  'The left of the table is settled law, and the right is built from it, one cell per action.',
  'Bottom-up order is the whole trick: nothing is read before it is proved.',
];

const COIN_SETS = [
  [1, 3, 4],
  [1, 2, 5],
  [2, 5],
  [1, 4, 6],
  [1, 3, 7],
  [2, 3, 7],
  [1, 5, 8],
  [3, 4, 9],
];

/** One bottom-up DP ladder, with this problem's own coin sets and amounts. */
export function buildForgeArcadeLevels(spec: ProblemArcadeSpec): ForgeLevel[] {
  const rng = arcadeRng(`${spec.pluginId}|forge`);
  return TITLES.map((title, index) => {
    // The gap level must have no 1-coin, so some amounts are genuinely impossible.
    const coins =
      index === 2
        ? rng.pick(COIN_SETS.filter((set) => !set.includes(1)))
        : rng.pick(COIN_SETS.filter((set) => set.includes(1)));
    const n = 6 + index * 2 + difficultyStep(spec.difficulty);
    return {
      id: arcadeLevelId(index),
      title,
      objective: `Fill dp[0..${n}] for coins {${coins.join(', ')}} and forge ${n}¢ in the fewest coins.`,
      lesson: arcadeLesson(spec, index, MECHANICS[index]!),
      coins: [...coins],
      n,
      par: n,
    };
  });
}
