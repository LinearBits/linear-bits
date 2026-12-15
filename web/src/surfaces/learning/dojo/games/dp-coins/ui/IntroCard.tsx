import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { type ForgeLevel } from '../engine/forge';
import { useForgeGame } from '../ForgeGameProvider';

/** Key legend for the current level — shared by the intro card and the controls bar. */
export function coinLegend(level: ForgeLevel): [string, string][] {
  return [
    ...level.coins.map((coin): [string, string] => [
      String(coin),
      `forge dp[i] via the ${coin}¢ coin — reads dp[i − ${coin}], only when it's a minimum`,
    ]),
    ['x', 'stamp ∞ — only when no coin reaches the cell'],
    ['r', 'restart the level'],
  ];
}

export function IntroCard() {
  const game = useForgeGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={coinLegend(level)} />;
}
