import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { declaresFork } from '../engine/fork';
import { FOLD_LABEL, useForkGame } from '../LcaGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['h / l', 'walk down — to the first or second child'],
  ['1-9', 'walk to child k — on a node wider than two'],
  ['u', 'climb up — back to the parent'],
  ['n', 'declare nil — no marked node in this subtree'],
  ['o', 'declare one hit — this node returns the one it holds'],
  ['f', 'declare the fork — two hits meet here: the lowest common ancestor'],
  ['↵', 'seal this leg — at its marked node (distance levels)'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useForkGame();
  const { level } = game;
  // Whether a fork verdict is ever declared is a fact about the fold, not about
  // the legs: a distance level with one marked node above the other needs that
  // warning just as much as a pure-LCA one does.
  const forked = declaresFork(level);
  const noFork = forked
    ? ''
    : 'No fork is ever declared here: one marked node sits above the other, so its hit climbs to the root and that marked node is the answer. ';
  const ending = level.legs
    ? `Then walk each leg down from ${forked ? 'the fork' : 'it'} and seal it: the two legs add up to the distance.`
    : `The level ends the moment ${forked ? 'the fork is declared' : 'the root reports'} — there is no distance to measure.`;

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail={`${FOLD_LABEL[level.fold]}. ${noFork}${ending}`}
    />
  );
}
