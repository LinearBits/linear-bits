import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useHeapGame } from '../HeapGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Invariant intact!',
  2: 'Well heaped',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useHeapGame();
  if (!game.complete) return null;

  const { level } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — compare before you press: swap
          only while the invariant is broken, and always with the smaller child.
        </>
      }
      finale={
        <>
          Dojo complete — the served strip came out sorted. You just ran heap sort by hand: n pops ×
          O(log n) sifts = O(n log n)!
        </>
      }
    />
  );
}
