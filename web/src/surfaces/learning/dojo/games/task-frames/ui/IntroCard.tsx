import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useTaskFramesGame } from '../TaskFramesGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['m', 'new max — count > maxF: maxF = count, countMax = 1'],
  ['t', 'tie — count = maxF: countMax += 1'],
  ['s', 'skip — count < maxF: the registers stay'],
  ['f', 'frame wins — answer = frame when frame ≥ len'],
  ['l', 'length wins — answer = len when len ≥ frame'],
  ['esc', 'restart the level'],
];

export function IntroCard() {
  const game = useTaskFramesGame();
  const { level } = game;
  const width = level.n + 1;

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail={`Walk the tallied bars: above maxF is a new max, equal is a tie, lower is a skip. Then the larger of frame = (maxF − 1)·(n + 1) + countMax and len is the answer — here every frame row but the last is ${width} wide.`}
    />
  );
}
