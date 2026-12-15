import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { SeesawPolicy } from '../engine/seesaw';
import { useTwoHeapsGame } from '../TwoHeapsGameProvider';

/**
 * Par comes from the recipe's own line, which is narrower than what the board
 * merely allows — on a rank level a chip that does not outrank the boundary
 * may still be seated left and is then evicted, costing an action with no
 * refusal. So the advice names the canonical seat, not the legal one.
 */
const SEAT_RULE: Record<SeesawPolicy, string> = {
  compare: 'seat a chip left only while it is at most the low root, otherwise right',
  lowFirst: 'seat every chip low and hand its root straight across',
  rank: 'seat a chip left only when it outranks the boundary root, otherwise right',
};

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfectly balanced!',
  2: 'Solid boundary work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useTwoHeapsGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const adds = level.ops.filter((op) => op.kind === 'add').length;
  const rank = level.policy === 'rank';

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars is par, action for action — the line the recipe itself takes:{' '}
          {SEAT_RULE[level.policy]}, pay the owed cross before anything else, and read only once the
          board is settled.
        </>
      }
      finale={<>Dojo complete — the two-heap boundary is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {rank
          ? `${countLabel(state.answers.length, 'Get')} answered — ${state.answers.join(', ')} — each one read straight off the boundary root, never by sorting the ${countLabel(adds, 'place')}.`
          : `${countLabel(state.answers.length, 'median')} read — ${state.answers.join(', ')} — each one straight off the roots, never by sorting the ${countLabel(adds, 'chip')} again.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        {level.policy === 'compare'
          ? 'One push and at most one cross per arrival: the heaps do the sifting, the size law does the rest.'
          : level.policy === 'lowFirst'
            ? 'Push low, hand across, square up — no comparison on the way in, and the ordering repaired by the handoff itself.'
            : 'Each Get moved the boundary down exactly one rank — and because the ranked side holds the top ranks of everything seen so far, a better arrival can push a name you already read back into the pool.'}
      </p>
    </DojoGameOutcome>
  );
}
