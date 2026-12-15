import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useOrbitGame } from '../OrbitChaseGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Flawless Orbit Master!',
  2: 'Cycle Locked & Resolved',
  1: 'Entrance Located',
};

export function CompleteCard() {
  const game = useOrbitGame();
  if (!game.complete) return null;

  const { level, state } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Floyd's mathematical elegance: The distance from Head to the Cycle Entrance is identical
          to the distance from the Rendezvous point to the Cycle Entrance modulo cycle length!
        </>
      }
      finale={<>Orbit Chase complete — Tortoise & Hare are in your muscle memory!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        Collision struck at node {state.rendezvousNode}, and cycle entrance confirmed at node{' '}
        <strong>{level.cycleStart}</strong> in exactly {countLabel(state.stepCount, 'move')}.
      </p>
    </DojoGameOutcome>
  );
}
