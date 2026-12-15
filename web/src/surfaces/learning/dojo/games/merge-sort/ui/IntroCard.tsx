import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { DojoStep } from '@/surfaces/learning/dojo/ui/DojoControlDock';
import { modeOf, type MergeLevel } from '../engine/merge';
import { useMergeGame } from '../MergeGameProvider';

const KEY_LEGEND: [string, string][] = [
  ['h', 'take the head of the left run'],
  ['l', 'take the head of the right run'],
  ['r', 'restart the level'],
];

const INTERSECT_LEGEND: [string, string][] = [
  ['h', 'pass the left head — it is the smaller one'],
  ['l', 'pass the right head — it is the smaller one'],
  ['t / =', 'take the match — both heads are equal'],
  ['r', 'restart the level'],
];

/** The keys this level's walk uses: a merge never matches, an intersection never takes one side. */
export function keyLegendFor(level: MergeLevel): DojoStep[] {
  return modeOf(level) === 'intersect' ? INTERSECT_LEGEND : KEY_LEGEND;
}

const DETAIL = {
  merge: 'Ties go left — that is what keeps a merge stable.',
  intersect:
    'Pass over the smaller head — nothing left in the other run is that small. Equal heads are a match: one copy on the belt, both runs step on. The walk ends when either run is empty.',
} as const;

export function IntroCard() {
  const game = useMergeGame();

  return (
    <DojoGameIntro
      game={game}
      keys={keyLegendFor(game.level)}
      detail={DETAIL[modeOf(game.level)]}
    />
  );
}
