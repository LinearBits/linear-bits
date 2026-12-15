import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useNextPermutationGame } from '../NextPermutationGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect dip and flip!',
  2: 'Solid next permutation',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useNextPermutationGame();
  if (!game.complete) return null;

  const { level, state, noDip, swaps, actions } = game;
  const n = level.nums.length;
  const tailLength = n - 1 - state.i;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: pin only on a strict rise, exchange only with a value
          strictly bigger than the dip, and seal only once lo and hi have met or crossed.
        </>
      }
      finale={<>Dojo complete — next permutation is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        <span className="font-mono text-ink">{level.nums.join(' ')}</span> became{' '}
        <span className="font-mono text-ink">{state.row.join(' ')}</span> in place, with{' '}
        {countLabel(swaps, 'swap')} and no second array.
      </p>
      {noDip ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          No pair rose, so the row was the last arrangement of its values. The next one wraps around
          to the first — the same {countLabel(n, 'value')} ascending, which is the whole row
          flipped.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The dip at i = {state.i} got the smallest bigger value from its tail, and the{' '}
          {countLabel(tailLength, 'value')} after it went from falling to ascending — the smallest
          tail it can have. Everything left of the dip never moved.
        </p>
      )}
    </DojoGameOutcome>
  );
}
