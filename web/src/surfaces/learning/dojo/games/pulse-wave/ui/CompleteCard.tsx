import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import { usePulseGame } from '../PulseWaveGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Flawless Pulse Wave Mastery!',
  2: 'Solid Kadane Execution',
  1: 'Subarray Settled',
};

export function CompleteCard() {
  const game = usePulseGame();
  if (!game.complete) return null;

  const { level, state } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means perfect par: never drag down a positive number with a negative history,
          and never abandon positive momentum.
        </>
      }
      finale={<>Pulse Wave conquered — Kadane is in your muscle memory!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        Settled {countLabel(level.nums.length, 'number')} in a single O(N) pass. Maximum subarray
        peak is <strong>{state.bestSum}</strong> across indices [{state.bestRange[0]}..
        {state.bestRange[1]}].
      </p>
    </DojoGameOutcome>
  );
}
