import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { chainOrder } from '../engine/chain';
import { useChainGame } from '../ChainGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect run!',
  2: 'Clean pointers',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useChainGame();
  if (!game.complete) return null;

  const { level, state } = game;
  const order = chainOrder(level, state).map((index) => level.values[index]);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means no wasted keys:{' '}
          {level.mode === 'reverse'
            ? 'save, wire, prev, curr — four beats per node, in that order.'
            : 'slow, fast, slow, fast — then call it the moment the answer is provable.'}
        </>
      }
      finale={<>Dojo complete — pointers hold no fear now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {level.mode === 'reverse'
          ? `${order.join(' → ')} — reversed in one pass with three pointers and no extra memory.`
          : state.mode === 'cycle' && state.verdict === 'cycle'
            ? 'Fast gains one node per round inside a loop, so a meeting is guaranteed — no visited set needed.'
            : 'Fast fell off the end, which is the proof a straight list can never loop.'}
      </p>
    </DojoGameOutcome>
  );
}
