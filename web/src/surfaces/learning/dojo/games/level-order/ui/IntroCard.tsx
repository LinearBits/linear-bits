import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { TiersLevel } from '../engine/tiers';
import { useLevelOrderGame } from '../LevelOrderGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['p', 'pop the queue head into the open level'],
  ['h', 'push the left child of the pop (binary)'],
  ['l', 'push its right child — only after the left one'],
  ['c', 'push its next child in order (n-ary)'],
  ['r', 'append the last pop — side view, i == sz-1'],
  ['x', 'zigzag: toggle the fill direction between levels'],
  [';', 'close the level once exactly sz nodes are popped'],
  ['esc', 'restart the level'],
];

/** What this level's loop adds, so the briefing never promises a key it refuses. */
function detailFor(level: TiersLevel): string {
  const push =
    level.arity === 'nary'
      ? 'push each child with c, in order'
      : 'push the left child with h, then the right with l';
  if (level.mode === 'zigzag') {
    return `Pop with p, ${push}, close with ; after sz pops — and press x once between levels to flip where values land.`;
  }
  if (level.mode === 'sideview') {
    return `Pop with p, ${push}, and press r on the last pop of each level (i == sz-1) before closing with ;.`;
  }
  return `Pop with p, ${push}, and close with ; once the sz nodes snapshotted at the level's start are all popped.`;
}

export function IntroCard() {
  const game = useLevelOrderGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={KEY_LEGEND} detail={detailFor(level)} />;
}
