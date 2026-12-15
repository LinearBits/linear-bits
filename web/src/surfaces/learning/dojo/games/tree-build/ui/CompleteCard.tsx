import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { heightOf, type PlantMode } from '../engine/plant';
import { SOURCE_NAME, useTreeBuildGame } from '../TreeBuildGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect build!',
  2: 'Solid rebuild',
  1: 'Level complete',
};

/**
 * Three stars is par, not "no refusals": par is the canonical run, so on the
 * array a legal-but-wasted picker step costs a star exactly like a refused key
 * does. Only the array has that second way to spend an action, so the advice
 * has to be told per source.
 */
const STAR_TIPS: Record<PlantMode, string> = {
  array:
    'Three stars means par, and par spends nothing extra: walk the picker straight to m = ⌊(l + r) / 2⌋ — a step past it costs an action too — then plant, go left, and only come back for the right half.',
  list: 'Three stars means par, and every refused key costs an action: open the node with h and finish its left half before t takes the head, seal an empty range with n, and go right only once the head is in.',
  stream:
    'Three stars means par, and every refused key costs an action: read the next token before you press — t for a value, n for a null — and plant a node before entering either of its children.',
};

export function CompleteCard() {
  const game = useTreeBuildGame();
  if (!game.complete) return null;

  const { level, state, total, actions } = game;
  const height = heightOf(state.root);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={STAR_TIPS[level.mode]}
      finale={<>Dojo complete — rebuilding a tree in recursion order is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(total, 'node')} planted and {countLabel(state.sealed, 'null')} sealed from the{' '}
        {SOURCE_NAME[level.mode]} — every token touched once, so the build is O(n).
      </p>
      {level.mode === 'array' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Planting the middle of every range keeps the halves within one of each other, so the tree
          stands {countLabel(height, 'level')} tall — height-balanced by construction.
        </p>
      ) : level.mode === 'list' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The head came off the list in inorder, one node per plant, so the values landed in sorted
          order without ever indexing into the list.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          One shared index walked the stream in preorder; every null was a real answer that closed a
          hole, and the tree came back exactly as it was serialized.
        </p>
      )}
    </DojoGameOutcome>
  );
}
