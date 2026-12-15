import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { CarryMode } from '../engine/carry';
import { useRunningScanGame } from '../RunningScanGameProvider';

/**
 * The legend a level actually plays by: only the keys of its own loop, so the
 * controller never offers a key that cannot matter on this board. Each line
 * leads with the clause the dock keeps.
 */
export const KEY_LEGEND: Record<CarryMode, [string, string][]> = {
  stock: [
    ['b', 'new low — minP = p, when p is below minP'],
    ['s', 'sell — best = p − minP, when that beats best'],
    ['h / .', 'hold — neither register changes'],
    ['esc', 'restart the level'],
  ],
  product: [
    ['x', 'swap hi and lo — on a negative, before choosing hi'],
    ['e', 'extend — hi = hi × v'],
    ['v', 'v alone — hi = v, a fresh run starts here'],
    ['esc', 'restart the level'],
  ],
  reach: [
    ['e', 'stretch reach — reach = i + nums[i], then i++'],
    ['w / .', 'walk — i++, reach already covers i + nums[i]'],
    ['y', 'reachable — reach covers the last index'],
    ['n', 'stuck — i is past reach'],
    ['esc', 'restart the level'],
  ],
};

/** What each loop asks for, so the briefing never promises another loop's keys. */
const MODE_DETAIL: Record<CarryMode, string> = {
  stock:
    'Each day makes exactly one update: a price below minP is a new low (b), a gain p − minP above best is a sell (s), anything else is a hold (h). minP starts at +∞, so day 0 is always a new low.',
  product:
    'nums[0] seeds hi, lo and best. On a negative, swap hi and lo first (x); then hi takes the bigger of hi × v (e) and v alone (v) — either on a tie — while lo and best follow on their own.',
  reach:
    'While i ≤ reach, read nums[i]: stretch (e) when i + nums[i] passes reach, walk (w) when it does not. Answer y as soon as reach covers the last index, or n once i has walked past reach.',
};

export function IntroCard() {
  const game = useRunningScanGame();
  const { level } = game;

  return (
    <DojoGameIntro game={game} keys={KEY_LEGEND[level.mode]} detail={MODE_DETAIL[level.mode]} />
  );
}
