import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { columnCount } from '../engine/valley';
import { useHistogramGame } from '../HistogramGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect pass!',
  2: 'Solid valley floor',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useHistogramGame();
  if (!game.complete) return null;

  const { level, state, rows, actions } = game;
  const bars = columnCount(level);
  const area = level.mode === 'area';

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        area
          ? 'Three stars means no refused keys: pop only a top that is strictly taller than the incoming bar, push whenever it is not, and flush only once every bar is in.'
          : 'Three stars means no refused keys: merge with o only while a chunk max is strictly larger than the incoming value, push whenever it is not — chunk mode has no flush.'
      }
      finale={<>Dojo complete — the nearest-smaller stack is yours now!</>}
    >
      {area ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          Largest rectangle: <strong className="text-ink">{state.best}</strong>.{' '}
          {countLabel(state.settled, 'rectangle')} settled across{' '}
          {rows > 1 ? `${countLabel(rows, 'row')} of ${bars} bars` : countLabel(bars, 'bar')} — each
          bar pushed once and popped once, so the pass cost {rows * bars * 2} keys at par.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          The stack ends {countLabel(state.stack.length, 'chunk')} high, reading{' '}
          {state.stack.join(' ≤ ')} — each entry a chunk max that never exceeds any value to its
          right, so sorting each chunk alone sorts the whole array.
        </p>
      )}
    </DojoGameOutcome>
  );
}
