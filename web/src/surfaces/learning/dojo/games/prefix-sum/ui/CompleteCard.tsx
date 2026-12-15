import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import { useLedgerGame } from '../LedgerGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect bookkeeping!',
  2: 'Clean ledger work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useLedgerGame();
  if (!game.complete) return null;

  const { level } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means no wasted keys: run the pass straight through, then take P[r] first and
          P[l−1] second — the walk between them is free.
        </>
      }
      finale={<>Dojo complete — prefix sums are yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        One pass of {countLabel(level.values.length, 'addition')} settled{' '}
        {countLabel(level.queries.length, 'range question')} — sum(l..r) = P[r] − P[l−1] every time.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        The build is paid once; each answer after it costs two picks. That flat price is what turns
        repeated range questions into constant-time lookups.
      </p>
    </DojoGameOutcome>
  );
}
