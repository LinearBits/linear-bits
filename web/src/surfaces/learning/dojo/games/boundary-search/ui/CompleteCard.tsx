import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { LAW_INFO, faceOf, payloadOf } from '../engine/verge';
import { useBoundarySearchGame } from '../BoundarySearchGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect bisect!',
  2: 'Boundary found',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useBoundarySearchGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const info = LAW_INFO[level.law];
  const flips = state.revealed.length;
  const n = level.cards.length;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: file every lit card before you cut, cut only the half
          the lamp rules out, and wait for an empty range before you emit or declare.
        </>
      }
      finale={<>Dojo complete — boundary bisect is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        {state.candidate !== null
          ? `The ${info.end} card with ${info.rule} is ${faceOf(level, state.candidate)} at index ${state.candidate}, so ${info.payloadName} is ${payloadOf(level, state.candidate)}.`
          : `No card satisfied ${info.rule} — ${info.noneMeaning ?? 'no boundary'}.`}
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(flips, 'flip')} settled {countLabel(n, 'card')}: every flip ruled out a half —
        filing the lit card into the slot first whenever the lamp lit — and the slot was only
        trusted once the range ran empty.
      </p>
    </DojoGameOutcome>
  );
}
