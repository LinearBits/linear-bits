import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import { useDigitsGame } from '../DigitsGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect grind!',
  2: 'Solid mill work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useDigitsGame();
  if (!game.complete) return null;

  const { level, state } = game;
  const settled = state.results.map((result, index) => {
    const op = level.ops[index]!;
    if (op.kind === 'reverse') return `${op.n} → ${result.value}`;
    if (op.kind === 'sum') return `Σ ${op.n} = ${result.value}`;
    return `${op.a} + ${op.b} = ${result.value}`;
  });

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means no wasted keys: compute each digit before you type it — mod 10 for a
          peel, the column sum mod 10 for an add.
        </>
      }
      finale={<>Dojo complete — the digit loops are yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        The mill settled {countLabel(settled.length, 'op')}: {settled.join(' · ')} — one digit per
        turn, nothing more.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Reverse, digit-sum, and addition all ran on the same two lines — take n mod 10, then divide
        by 10. A carry is the only extra gear addition needs.
      </p>
    </DojoGameOutcome>
  );
}
