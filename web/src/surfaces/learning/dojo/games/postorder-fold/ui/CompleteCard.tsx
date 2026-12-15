import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { leafRounds } from '../engine/fold';
import { useFoldGame } from '../PostorderFoldGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect fold!',
  2: 'Solid postorder',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useFoldGame();
  if (!game.complete) return null;

  const { level, state, actions, returnedCount } = game;
  const root = state.returned[0] ?? 0;
  const skipped = level.nodes.length - returnedCount;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: call into every child before you resolve, and make the
          one decision the recipe makes at each node.
        </>
      }
      finale={<>Dojo complete — the postorder fold is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {level.mode === 'height'
          ? `The root returned ${root}: ${countLabel(returnedCount, 'node')} each returned exactly once, and the tree is ${root} tall.`
          : level.mode === 'sum'
            ? `The root returned ${root}: every node's value entered exactly one ledger, so the whole tree sums to ${root}.`
            : level.mode === 'balanced'
              ? root === -1
                ? `The root returned −1. The flag was raised once and carried up through every ancestor${skipped > 0 ? `, and ${countLabel(skipped, 'node')} never needed a call at all` : ''}.`
                : `The root returned ${root}: every node's two sides differed by at most 1, so the tree is balanced.`
              : level.mode === 'diameter'
                ? `The root returned height ${root}, and best stayed aside at ${state.best}: the diameter is ${countLabel(state.best, 'edge')}, found by testing each node's bend once.`
                : `${countLabel(leafRounds(state.returned).length, 'round')} of leaves, read straight off the heights: a node of height k falls in round k.`}
      </p>
    </DojoGameOutcome>
  );
}
