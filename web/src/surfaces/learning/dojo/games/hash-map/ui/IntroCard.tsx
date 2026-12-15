import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBucketGame } from '../BucketGameProvider';

export const KEY_LEGEND: [string, string][] = [
  ['0–8', 'choose the bucket h(key) = key mod m'],
  ['l', 'walk one cell down the chain'],
  ['↵', 'claim this cell — it holds the key'],
  ['x', 'declare a miss — only at the end of the chain'],
  ['r', 'restart the level'],
];

export function IntroCard() {
  const game = useBucketGame();
  const { level } = game;

  return (
    <DojoGameIntro
      game={game}
      keys={KEY_LEGEND}
      detail={`m = ${level.buckets} buckets · separate chaining`}
    />
  );
}
