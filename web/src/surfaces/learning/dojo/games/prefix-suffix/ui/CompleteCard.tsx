import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { usePrefixSuffixGame } from '../PrefixSuffixGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Both sides, perfectly!',
  2: 'Solid two-pass product',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = usePrefixSuffixGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const n = level.nums.length;
  const zeros = level.nums.filter((value) => value === 0).length;
  const negatives = level.nums.filter((value) => value < 0).length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: write before you fold at every cell, in both passes,
          and turn around only once i is past the last slot.
        </>
      }
      finale={<>Dojo complete — prefix × suffix products are yours now!</>}
    >
      <p className="xs-outcome-line">
        out now reads <span className="xs-outcome-line__row">[{state.out.join(', ')}]</span> —{' '}
        {countLabel(n, 'product')} of the others, from two passes over {countLabel(n, 'value')} and
        two running products.
      </p>
      <p className="xs-outcome-line">
        {zeros >= 2
          ? 'Two zeros meant every slot had a 0 among its others: all zero, and still no division to trip on.'
          : zeros === 1
            ? 'The 0 zeroed every slot but its own: its own slot was written before the 0 was folded in, on both passes.'
            : negatives > 0
              ? `${countLabel(negatives, 'negative')} rode through pre and suf like any other value — each slot’s sign is the sign of the others’ product.`
              : 'Each slot read pre and suf before nums[i] was folded into either: nums[i] never touched its own product.'}
      </p>
    </DojoGameOutcome>
  );
}
