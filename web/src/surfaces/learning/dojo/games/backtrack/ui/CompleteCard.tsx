import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBacktrackGame } from '../BacktrackGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect run!',
  2: 'Nicely done',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useBacktrackGame();
  if (!game.complete) return null;

  const { level } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — foresee dead ends before you
          place.
        </>
      }
      finale={<>Dojo complete — you just lived the backtracking algorithm!</>}
    />
  );
}
