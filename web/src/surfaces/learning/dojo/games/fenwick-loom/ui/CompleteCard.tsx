import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useFenwickGame } from '../FenwickLoomGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Binary Loom Master!',
  2: 'Clean Bit Traversal',
  1: 'Loom Woven',
};

export function CompleteCard() {
  const game = useFenwickGame();
  if (!game.complete) return null;

  const { state } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Every integer is a unique sum of powers of 2. Fenwick trees map interval responsibilities
          to these binary components, giving O(log N) prefix queries and point updates with zero
          pointers!
        </>
      }
      finale={<>Fenwick Loom complete — BIT operations are in your muscle memory!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        All queries and point updates completed cleanly in {state.hopCount} LSB transitions.
      </p>
    </DojoGameOutcome>
  );
}
