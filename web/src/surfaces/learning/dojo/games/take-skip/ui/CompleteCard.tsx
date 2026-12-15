import { useMemo } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { useTakeSkipGame } from '../TakeSkipGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect ledger!',
  2: 'Solid walk',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useTakeSkipGame();
  // Only credit the prunes this board actually has: a coin set with no repeated
  // value never skips a twin, and one answer was never at risk of a repeat.
  const items = game.level.items;
  const twins = useMemo(() => new Set(items).size < items.length, [items]);
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const n = level.items.length;
  const repeats = state.ledger.length > 1;

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: record when the rule says so, take every item the rule
          allows, skip only what it forbids, and pop only an exhausted node.
        </>
      }
      finale={<>Dojo complete — start-index recursion is yours now!</>}
    >
      {level.mode === 'subsets' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.ledger.length, 'subset')} of {countLabel(n, 'item')} recorded, one per
          call: the walk had exactly 2^{n} nodes and wrote each down on entry.
        </p>
      ) : level.mode === 'choose' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.ledger.length, 'combination')} of {level.k} from 1..{n}, each increasing
          because the start index only ever moves forward.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {countLabel(state.ledger.length, 'combination')} summing to {level.target}
          {repeats && twins ? ', none of them twice' : ''}:{' '}
          {twins ? 'the sorted break and the twin skip' : 'the sorted break'} did the pruning.
        </p>
      )}
    </DojoGameOutcome>
  );
}
