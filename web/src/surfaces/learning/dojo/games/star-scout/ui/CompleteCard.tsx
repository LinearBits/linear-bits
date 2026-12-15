import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useScoutGame } from '../StarScoutGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Flawless A* Scout!',
  2: 'Goal Extracted',
  1: 'Citadel Penetrated',
};

export function CompleteCard() {
  const game = useScoutGame();
  if (!game.complete) return null;

  const { state } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Because Manhattan distance is admissible (never overestimates) and consistent on a grid,
          A* is mathematically guaranteed to uncover the optimal shortest path while bypassing huge
          swaths of irrelevant nodes.
        </>
      }
      finale={<>Star Scout complete — heuristic pathfinding is in your muscle memory!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        Shortest path locked in {state.expansions} expansions!
      </p>
    </DojoGameOutcome>
  );
}
