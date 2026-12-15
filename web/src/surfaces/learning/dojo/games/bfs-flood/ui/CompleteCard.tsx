import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useFloodGame } from '../FloodGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect flood!',
  2: 'Well watered',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useFloodGame();
  if (!game.complete) return null;

  const { level, message } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars — every mistake costs an action, so
          always serve the head of the queue: position 1, the oldest discovery.
        </>
      }
      finale={<>Dojo complete — the FIFO flood is in your hands now!</>}
    >
      {message ? <p className="mt-2.5 text-center text-sm text-ink2">{message}</p> : null}
    </DojoGameOutcome>
  );
}
