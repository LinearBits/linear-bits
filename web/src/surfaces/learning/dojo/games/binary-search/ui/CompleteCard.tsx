import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBisectGame } from '../BisectGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect bisection!',
  2: 'Cleanly halved',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useBisectGame();
  if (!game.complete) return null;

  const { level } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — probe first, let the comparison
          pick the half, and never discard against it.
        </>
      }
      finale={<>Dojo complete — you can halve any haystack in log₂(n) probes now!</>}
    />
  );
}
