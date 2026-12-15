import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { answerOf } from '../engine/compact';
import { useReadWriteGame } from '../ReadWriteGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean compaction!',
  2: 'Solid read/write pass',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useReadWriteGame();
  if (!game.complete) return null;

  const { level, state, keepers, writes, actions } = game;
  const n = level.values.length;
  const answer = answerOf(level, state).join(' ');

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: keep every value the recipe keeps, skip every one it
          drops, and only {level.mode === 'zeros' ? 'fill' : 'return'} once r has read the whole
          row.
        </>
      }
      finale={<>Dojo complete — the read/write pointer pattern is yours now!</>}
    >
      {level.mode === 'zeros' ? (
        <>
          <p className="mt-2.5 text-center text-sm text-ink2">
            The row now reads <span className="font-mono text-ink">{answer}</span> —{' '}
            {countLabel(keepers, 'non-zero')} in their original order, then{' '}
            {countLabel(n - keepers, 'zero')}, rewritten in place with {countLabel(writes, 'write')}{' '}
            and no second array.
          </p>
          <p className="mt-2.5 text-center text-sm text-ink2">
            r read each of the {n} slots once and w wrote each slot once: {n} reads plus{' '}
            {countLabel(n - keepers, 'fill')} — O(n) time, O(1) extra space.
          </p>
        </>
      ) : (
        <>
          <p className="mt-2.5 text-center text-sm text-ink2">
            Returned k = {state.k}: nums[0..{(state.k ?? 1) - 1}] reads{' '}
            <span className="font-mono text-ink">{answer}</span>
            {state.k !== null && state.k < n
              ? ` — the ${countLabel(n - state.k, 'slot')} past it still hold${n - state.k === 1 ? 's' : ''} leftovers, and the problem says they do not matter.`
              : ' — every value was distinct, so every write was a self-copy and k = n.'}
          </p>
          <p className="mt-2.5 text-center text-sm text-ink2">
            Comparing with nums[r − 1] is safe in place: a write lands at w ≤ r, and the only write
            that can touch slot r − 1 is a self-copy — so it still holds its original value when r
            reads the slot after it.
          </p>
        </>
      )}
    </DojoGameOutcome>
  );
}
