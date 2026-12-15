import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { ORDER_LABEL, useCanopyGame } from '../CanopyGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect walk!',
  2: 'Clean traversal',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useCanopyGame();
  if (!game.complete) return null;

  const { level, state } = game;
  const walked = state.visited.map((index) => level.nodes[index]!.value).join(' → ');

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Finish in {level.par} actions or fewer for three stars: walk straight to the next node the
          order demands, never past it.
        </>
      }
      finale={<>Dojo complete — every DFS order is in your hands now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {ORDER_LABEL[level.order]}: {walked}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Every edge was crossed at most twice — down and back up — which is why a traversal is O(n)
        however the tree leans.
      </p>
    </DojoGameOutcome>
  );
}
