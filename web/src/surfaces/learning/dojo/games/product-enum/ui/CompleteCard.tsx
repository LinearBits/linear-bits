import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { createState } from '../engine/odometer';
import { useProductEnumGame } from '../ProductEnumGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect roll!',
  2: 'Solid odometer',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useProductEnumGame();
  if (!game.complete) return null;

  const { level, state, actions, total } = game;
  const sizes = level.slots.map((slot) => slot.menu.length);
  // The engine's counters cover the whole roll, and a mid-roll level hands the
  // player a board that has already been rolled part-way: the opening state says
  // how much of the roll was not theirs.
  const opened = createState(level);
  const mine = state.commits + state.carries - opened.commits - opened.carries;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: set only a candidate the open wheel has not tried under
          this prefix, and carry only once every candidate has run.
        </>
      }
      finale={<>Dojo complete — product enumeration is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {sizes.join(' × ')} = {countLabel(total, 'reading')}, and the row visited every one of them:{' '}
        {countLabel(state.commits, 'wheel set')} and {countLabel(state.carries, 'carry', 'carries')}{' '}
        were the whole roll
        {/* On a mid-roll level the counters include the readings the board opened
            with, so say so rather than let them contradict the action badge. */}
        {level.start > 0 ? `, and the last ${mine} of them were yours` : ''}.
      </p>
      {state.dupes > 0 ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.dupes, 'reading')} came round a second time and the key set dropped{' '}
          {state.dupes === 1 ? 'it' : 'them'} — the loop still visits every product; only the ledger
          stays distinct, at {state.emitted.length}.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          No reading was skipped and none came round twice, because each candidate ran exactly once
          under each prefix.
        </p>
      )}
    </DojoGameOutcome>
  );
}
