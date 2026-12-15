import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { guestsIn } from '../engine/desk';
import { useDeskGame } from '../DeskGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Flawless shift!',
  2: 'Solid desk work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useDeskGame();
  if (!game.complete) return null;

  const { state, actions } = game;
  const guests = guestsIn(state);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means one settle per call: walk to the slot the invariant already picked, then
          commit — never guess from where you stand.
        </>
      }
      finale={<>Dojo complete — the front desk runs itself now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        The shift ends with {countLabel(guests.length, 'guest')} in house
        {guests.length > 0 ? ` — ${guests.join(', ')}` : ''} — and the lowest-free rule never bent
        once.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Walking the desk was free; every call cost exactly one settle. Holding one invariant under
        every call order is the whole of a design problem.
      </p>
    </DojoGameOutcome>
  );
}
