import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import type { BitOp } from '../engine/bits';
import { useBitsGame } from '../BitsGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect forging!',
  2: 'Solid smith work',
  1: 'Level complete',
};

/** Only the identities this level actually ran — a one-op level used one. */
function identitiesUsed(ops: readonly BitOp[]): string[] {
  const used: string[] = [];
  if (ops.some((op) => op.kind === 'count')) {
    used.push('n AND (n-1) snuffed lamps one at a time');
  }
  if (ops.some((op) => op.kind === 'power')) {
    used.push('a single probe told powers from the rest');
  }
  if (ops.some((op) => op.kind === 'single')) used.push('XOR erased the pairs');
  if (ops.some((op) => op.kind === 'extract')) {
    used.push('shifts walked bits down to the mask');
  }
  return used;
}

export function CompleteCard() {
  const game = useBitsGame();
  if (!game.complete) return null;

  const { level, actions } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted strikes: the right tool first every time, and a verdict the
          moment the lamps have proved it.
        </>
      }
      finale={<>Dojo complete — the bit identities are yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(level.ops.length, 'op')} settled — {identitiesUsed(level.ops).join('; ')}.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        No loop ever visited a lamp it did not need — that economy is exactly what the bit problems
        in this family are built on.
      </p>
    </DojoGameOutcome>
  );
}
