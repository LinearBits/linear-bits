import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { tailCutMade, walkOrder } from '../engine/splice';
import { useSpliceGame } from '../ListSpliceGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect splice!',
  2: 'Clean pointers',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useSpliceGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const order = walkOrder(state);
  const values = order.map((index) => state.nodes[index]!.value);
  const cuts = state.alive.filter((alive, index) => !alive && index !== state.held).length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: cut only on count k, pay every back write the moment it
          is owed, and let the map — never a walk — find the node.
        </>
      }
      finale={<>Dojo complete — the pointer splice is yours now!</>}
    >
      {level.mode === 'josephus' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Soldier {values[0]} stands alone after {countLabel(cuts, 'cut')}, every one of them
          cur.next = cur.next.next — the ring never needed a prev pointer, only a cursor that stops
          one short.
        </p>
      ) : level.mode === 'kth' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(cuts, 'node')} cut, {countLabel(values.length, 'survivor')} left reading{' '}
          {values.join(' ⇄ ')}.{' '}
          {tailCutMade(state)
            ? 'Every cut but the tail’s was two writes: prev.next = next, then next.prev = prev — the last node had no next to fix'
            : 'Each cut was two writes: prev.next = next, then next.prev = prev'}
          , and the list walks both ways again.
        </p>
      ) : level.mode === 'sortedRing' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The ring reads {values.join(' → ')} ↻ — {countLabel(level.inserts?.length ?? 0, 'value')}{' '}
          linked in, each from wherever the head happened to be, and the order still breaks in
          exactly one place.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Strip drained. The cache holds{' '}
          {order.length
            ? order.map((index) => `key ${state.nodes[index]!.key}`).join(', ')
            : 'nothing'}{' '}
          most recent first, and every get answered{' '}
          {state.answers.map((answer) => (answer === null ? 'miss' : answer)).join(', ') ||
            'nothing'}
          . Not one key was found by walking.
        </p>
      )}
    </DojoGameOutcome>
  );
}
