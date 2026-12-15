import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { usePincerGame } from '../PincerGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect squeeze!',
  2: 'Nicely pinched',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = usePincerGame();
  if (!game.complete) return null;

  const { level } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — let each comparison pick the
          pointer, and never move against the sum.
        </>
      }
      finale={<>Dojo complete — the converging-pointers pass is in your hands now!</>}
    />
  );
}
