import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { countLabel } from '@/lib/utils/plural';
import { encodedTray } from '../engine/press';
import { usePressGame } from '../PressGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect press run!',
  2: 'Clean galley work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = usePressGame();
  if (!game.complete) return null;

  const { state, actions } = game;
  const encoded = encodedTray(state);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no wasted keys: absorb to each boundary, stamp exactly there, and give a
          verdict the moment the pointers prove it.
        </>
      }
      finale={<>Dojo complete — the one-pass string scan is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {/* A broken mirror leaves its tail untouched — that early exit IS the
            lesson, so the claim must not say every pair was visited. */}
        {encoded
          ? state.verdicts.includes('broken')
            ? `The tray reads ${encoded} — each tile touched at most once, and a broken pair ended its mirror without reading the rest.`
            : `The tray reads ${encoded} — every tile touched exactly once.`
          : state.verdicts.includes('broken')
            ? 'A single unequal pair settled its verdict early — the untouched tail is the savings.'
            : 'Every pair was touched exactly once — no reversed copy, no rescans.'}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        One pass and O(1) working state settled every op — an open run or two pointers is all the
        press ever carries.
      </p>
    </DojoGameOutcome>
  );
}
