import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { type WindowLevel } from '../engine/window';
import { useWindowGame } from '../WindowGameProvider';

const MIN_SUM_LEGEND: [string, string][] = [
  ['l', 'grow — extend R right, only while the sum falls short'],
  ['h', 'shrink — drop the left chip, only once the sum qualifies'],
  ['r', 'restart the level'],
];

const MAX_DISTINCT_LEGEND: [string, string][] = [
  ['l', 'grow — extend R right, only while the kinds stay within the limit'],
  ['h', 'shrink — drop the left chip, only once too many kinds crowd in'],
  ['r', 'restart the level'],
];

const FIXED_MAX_SUM_LEGEND: [string, string][] = [
  ['l', 'grow — add the next chip until the window holds exactly k'],
  ['h', 'shrink — drop the left chip before sliding right'],
  ['r', 'restart the level'],
];

/** Key legend for the current level — shared by the intro card and the controls bar. */
export function windowLegend(level: WindowLevel): [string, string][] {
  return level.mode === 'min-sum'
    ? MIN_SUM_LEGEND
    : level.mode === 'fixed-max-sum'
      ? FIXED_MAX_SUM_LEGEND
      : MAX_DISTINCT_LEGEND;
}

export function IntroCard() {
  const game = useWindowGame();
  const { level } = game;
  const rule =
    level.mode === 'fixed-max-sum'
      ? [
          `Grow to exactly ${level.target} chips → record the sum`,
          'Drop the left chip, then add the next right chip → slide one place',
          'Best sum → Recorded automatically, even when every sum is negative',
        ].join('\n')
      : level.mode === 'min-sum'
        ? [
            `Sum < ${level.target} → Grow — still short of the target`,
            `Sum ≥ ${level.target} → Shrink — hunt a shorter window`,
            'Best → Recorded automatically',
          ].join('\n')
        : [
            `≤ ${level.target} kinds → Grow — the basket is still legal`,
            `> ${level.target} kinds → Shrink — drop fruit until a kind leaves`,
            'Best → Recorded automatically',
          ].join('\n');

  return <DojoGameIntro game={game} keys={windowLegend(level)} detail={rule} />;
}
