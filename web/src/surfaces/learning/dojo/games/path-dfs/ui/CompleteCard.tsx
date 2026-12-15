import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { deadEndsPopped, delveLabel, usePathDfsGame } from '../PathDfsGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect delve!',
  2: 'Solid path walk',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = usePathDfsGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const label = (node: number) => delveLabel(level, node);
  const recorded = state.ledger.map((path) => path.map(label).join(' → '));
  const found = state.ledger[0];
  // Read the dead ends off the board: `actions` also counts refused keys.
  const deadEnds = found ? deadEndsPopped(state, found) : 0;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: take the lowest untried exit that is open, record
          before you pop, and only pop once no exit here is still open.
        </>
      }
      finale={<>Dojo complete — the path stack is yours now!</>}
    >
      {level.mode === 'first' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {found ? (
            <>
              The buffer came back whole as {recorded[0]} —{' '}
              {deadEnds === 0
                ? 'no dead end on the way.'
                : `${countLabel(deadEnds, 'dead end')} popped off it and left visited, so nothing was walked twice.`}
            </>
          ) : (
            'The buffer emptied without ever standing on D: every reachable cell was tried and popped, which is the walk returning false.'
          )}
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(recorded.length, level.mode === 'leaves' ? 'root-to-leaf path' : 'path')}{' '}
          recorded in loop order: {recorded.join(' · ')}.
        </p>
      )}
      <p className="mt-2.5 text-center text-sm text-ink2">
        {level.mode === 'first'
          ? 'One push per cell entered, one pop per dead end, one hand-back: the path was never rebuilt, only read.'
          : 'Every push met its pop, and the buffer was only ever read at a target — that is the whole path-stack idiom.'}
      </p>
    </DojoGameOutcome>
  );
}
