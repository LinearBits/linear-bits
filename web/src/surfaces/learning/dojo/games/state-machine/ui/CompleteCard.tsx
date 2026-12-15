import { useMemo } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { blockedGates, simulateCanonical, totalIn } from '../engine/turnstile';
import { useTurnstileGame } from '../TurnstileGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect fold!',
  2: 'Solid station work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useTurnstileGame();
  const { level, state, actions } = game;
  // Every move of a finished run was forced, so the canonical fold made exactly
  // the drops the player made: a station can have bricked exits the fold never
  // sends anybody into, and saying otherwise would report a drop that never was.
  const dropped = useMemo(() => {
    try {
      return simulateCanonical(level).dropped;
    } catch {
      return 0;
    }
  }, [level]);
  if (!game.complete) return null;

  const bricked = blockedGates(level);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted keys: read the arrow on the gate the station is asking about,
          press f when it opens and x when it does not, then total the gates once.
        </>
      }
      finale={<>Dojo complete — state-machine counting is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(level.states.length, 'gate')} held the whole count, and{' '}
        {countLabel(totalIn(state), 'traveller')} came through to the end —{' '}
        {bricked === 0
          ? 'and no exit on this machine was bricked up, so nobody was ever dropped.'
          : dropped > 0
            ? `${countLabel(bricked, 'exit')} on this machine led nowhere, so ${countLabel(dropped, 'traveller')} stopped being counted there.`
            : `${countLabel(bricked, 'exit')} on this machine led nowhere, though this fold was never long enough to send anybody into one.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        The record itself was never kept — only which gate each traveller was standing in. That is
        the whole trick: a fixed, tiny state, folded once per character.
      </p>
    </DojoGameOutcome>
  );
}
