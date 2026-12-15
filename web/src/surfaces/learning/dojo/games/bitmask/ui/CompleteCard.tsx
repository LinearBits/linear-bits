import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import type { MaskOp } from '../engine/mask';
import { useMaskGame } from '../MaskGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect combination!',
  2: 'Solid vault work',
  1: 'Level complete',
};

/** Only the identities this level actually ran — a one-op level ran one. */
function identitiesUsed(ops: readonly MaskOp[]): string[] {
  const used: string[] = [];
  if (ops.some((op) => op.kind === 'build')) {
    used.push('mask |= 1 << i added an item without touching the others');
  }
  if (ops.some((op) => op.kind === 'test')) {
    used.push('(mask >> i) & 1 answered membership in one shift');
  }
  if (ops.some((op) => op.kind === 'popcount')) {
    used.push('the lit dials counted the size of the set');
  }
  if (ops.some((op) => op.kind === 'enumerate')) {
    used.push('(sub − 1) & mask walked every submask and nothing outside it');
  }
  return used;
}

export function CompleteCard() {
  const game = useMaskGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted keys: let the register answer before you press, so every
          action lands on the op in front of you and nothing is pressed twice.
        </>
      }
      finale={<>Dojo complete — masks are just numbers to you now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(level.ops.length, 'op')} settled over {countLabel(level.n, 'dial')}, register
        resting at {state.mask} — {identitiesUsed(level.ops).join('; ')}.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Every subset here was one integer, so a set operation was an arithmetic one. That is what
        lets subset DP index its table by mask and find each smaller part already solved.
      </p>
    </DojoGameOutcome>
  );
}
