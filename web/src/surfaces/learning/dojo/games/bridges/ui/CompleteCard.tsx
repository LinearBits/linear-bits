import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useFaultLineGame } from '../FaultLineGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Textbook survey!',
  2: 'Solid survey work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useFaultLineGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const found = state.bridges.length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted keys: descend into fresh caverns, record every tunnel that
          lands on a cavern already numbered, and judge each climb the moment you make it.
        </>
      }
      finale={<>Dojo complete — bridges are yours now!</>}
    >
      {/* A verdict follows a climb, not a tunnel: every cavern below the mouth
          is climbed out of once, so the judged count is caverns - 1. The rest of
          the tunnels were recorded with b and never came up for judgment. */}
      <p className="mt-2.5 text-center text-sm text-ink2">
        You numbered {countLabel(level.nodes, 'cavern')}, walked{' '}
        {countLabel(level.edges.length, 'tunnel')}, judged the{' '}
        {countLabel(level.nodes - 1, 'tunnel')} you climbed back out of, and came back with{' '}
        {countLabel(found, 'fault line')}.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        The verdict never looked at the whole map: a tunnel down to a cavern is the only way in
        exactly when the earliest arrival anything beneath it can reach is still later than the
        arrival of the cavern above — low[v] &gt; disc[u].
      </p>
    </DojoGameOutcome>
  );
}
