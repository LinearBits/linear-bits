import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { MODE_NAME, useLevelOrderGame } from '../LevelOrderGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect drain!',
  2: 'Solid drain',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useLevelOrderGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  // Side view returns ONE flat list, not a list per level — the rows just happen
  // to hold one value each.
  const answer =
    level.mode === 'sideview'
      ? `[${state.rows.flat().join(', ')}]`
      : state.rows.map((row) => `[${row.join(', ')}]`).join(' ');

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: push every child before the next pop, left before
          right, and close only when the snapshot count says the level is spent.
        </>
      }
      finale={<>Dojo complete — {MODE_NAME[level.mode]} is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(level.nodes.length, 'node')} popped once each across{' '}
        {countLabel(state.rows.length, 'level')}, and {MODE_NAME[level.mode]} came out as {answer}.
      </p>
      {level.mode === 'zigzag' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The queue never changed direction — only the slot each value landed in did, and one toggle
          at each level boundary after the first was all it took.
        </p>
      ) : level.mode === 'sideview' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Each appended value was simply pop sz-1 of its level: the snapshot found the rightmost
          node without ever looking at a right pointer.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Every row is one snapshot: sz = len(q) read before the first pop, and the level closed the
          instant those sz nodes were gone — the queue itself carried straight on into the next row.
        </p>
      )}
    </DojoGameOutcome>
  );
}
