import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { colsOf } from '../engine/trail';
import { useTrailGame } from '../WordSearchGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Clean trail!',
  2: 'Solid grid search',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useTrailGame();
  if (!game.complete) return null;

  const { level, state, actions } = game;
  const cells = level.rows.length * colsOf(level);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: step only into the first fitting neighbour in
          north-east-south-west order, restore only once no direction still fits, and claim a whole
          word before you move.
        </>
      }
      finale={<>Dojo complete — mark, recurse, restore is yours now!</>}
    >
      {state.outcome === 'found' ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {level.words[0]} traced through {countLabel(state.trail.length, 'cell')} — the search
          returned the moment the trail spelled it, with every earlier mark restored.
        </p>
      ) : state.found.length > 0 ? (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {state.found.join(', ')} claimed and cut from the trie; the scan then ran off the{' '}
          {countLabel(cells, 'cell')} with nothing left that could begin a word.
        </p>
      ) : (
        <p className="mt-2.5 text-center text-sm text-ink2">
          {level.words.join(', ')} {level.words.length === 1 ? 'is' : 'are'} provably absent: every
          viable start was walked dry and the scan stepped past all {cells} cells.
        </p>
      )}
    </DojoGameOutcome>
  );
}
