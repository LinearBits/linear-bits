import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { peakOf } from '../engine/horizon';
import { useHorizonGame } from '../HorizonGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean sweep!',
  2: 'Solid beam work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useHorizonGame();
  if (!game.complete) return null;

  const { level, events, actions } = game;
  const peak = peakOf(level);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted keys: one press per event, and a record only in the instant
          the count beats your best.
        </>
      }
      finale={<>Dojo complete — the sweep line is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {level.mode === 'first-peak'
          ? `The count first reached ${peak.overlap} at coordinate ${peak.pos} — the height and the place both fell out of the same walk.`
          : `The tallest the beam ever got was ${countLabel(peak.overlap, 'span')}, and the running count said so the instant it happened.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        The beam stopped {countLabel(events.length, 'time')} — twice per span, never at a coordinate
        in between. Sorting the boundaries costs O(n log n) and the walk after it costs O(n), so the
        width of the coastline never enters the bill.
      </p>
    </DojoGameOutcome>
  );
}
