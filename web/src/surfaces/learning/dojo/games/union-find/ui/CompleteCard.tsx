import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useBridgeGame } from '../BridgeGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Harbor master!',
  2: 'Bridges well built',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useBridgeGame();
  if (!game.complete) return null;

  const { level } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — climb to each root before you
          answer, and always hang the smaller tree under the bigger root.
        </>
      }
      finale={
        <>Dojo complete — union–find is in your hands: roots, ranks, and redundant bridges!</>
      }
    />
  );
}
