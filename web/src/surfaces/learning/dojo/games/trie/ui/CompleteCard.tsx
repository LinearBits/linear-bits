import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { wordsIn } from '../engine/grove';
import { useGroveGame } from '../GroveGameProvider';
import { countLabel } from '@/lib/utils/plural';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect walk!',
  2: 'Solid grove work',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useGroveGame();
  if (!game.complete) return null;

  const { state } = game;
  const words = wordsIn(state);

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      tip={
        <>
          Three stars means no wasted keys: walk each letter once, then settle the op the moment the
          walk has proved the answer.
        </>
      }
      finale={<>Dojo complete — prefix trees are yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">
        The grove holds {words.join(', ')} in {countLabel(state.nodes.length - 1, 'node')} — shared
        prefixes cost nothing twice.
      </p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        Every op cost the length of its word, not the size of the dictionary. That independence is
        what autocomplete is built on.
      </p>
    </DojoGameOutcome>
  );
}
