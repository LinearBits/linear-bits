import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useHalvesGame } from '../HalvesGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect survey!',
  2: 'Solid meet in the middle',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useHalvesGame();
  if (!game.complete) return null;

  const { level, state, left, actions } = game;
  const halfCost = 2 ** left.length;
  const wholeCost = 2 ** level.items.length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: press the branch the trail says is still owed, swap
          only a genuine inversion, and let one dial buy exactly one verdict.
        </>
      }
      finale={<>Dojo complete — meet in the middle is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        Half the valley is {countLabel(halfCost, 'subset')}, where the whole valley would have been{' '}
        {countLabel(wholeCost, 'subset')} — that gap is the entire trick.
      </p>
      {level.phases === 1 ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          You logged {countLabel(state.leftSums.length, 'subset sum')} by hand. The other team is
          holding its own table already; joining the two is the next level.
        </p>
      ) : level.phases === 2 ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The far table now reads {state.table.join(', ')} — in order. Sorting one side is the step
          that turns the join from a scan into a search.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.pairs.length, 'pair')} reached {level.target}, and every left sum was
          answered by probing the sorted table rather than sweeping it.
        </p>
      )}
    </DojoGameOutcome>
  );
}
