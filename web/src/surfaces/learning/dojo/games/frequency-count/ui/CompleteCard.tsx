import { countLabel } from '@/lib/utils/plural';
import { DojoGameOutcome } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import { spendFraming } from '../engine/tally';
import { useTallyGame } from '../FrequencyCountGameProvider';

const STAR_TITLES: Record<1 | 2 | 3, string> = {
  3: 'Perfect tally!',
  2: 'Solid two passes',
  1: 'Level complete',
};

export function CompleteCard() {
  const game = useTallyGame();
  if (!game.complete) return null;

  const { level, state, keys, actions } = game;
  // Only the count pass is guaranteed to touch every item: a demand that
  // settles short leaves its remaining letters unread, so the source rail is
  // what can honestly be counted here.
  const counted = level.source.length;
  const passes =
    level.mode === 'spend' && level.demands.length > 1
      ? `one count pass and ${countLabel(level.demands.length, 'demand pass', 'demand passes')}, each spending from the same tally.`
      : level.mode === 'mode'
        ? 'the whole answer came out of one count pass, one read of the rack, and one walk back over the shelf.'
        : 'the whole answer came out of one count pass and one second pass.';

  let outcome: string;
  if (level.mode === 'cancel') {
    outcome = state.verdicts[0]
      ? 'Every cell came back to 0: s and t hold the same letters the same number of times.'
      : 'A cell was left off 0, so the tallies do not cancel and the strings are not anagrams.';
  } else if (level.mode === 'spend') {
    const fit = state.verdicts.filter(Boolean).length;
    // Named the way this level's board names its rails: a subset-words rung
    // holding one word is a word checked against a text, not a ransom note.
    outcome =
      spendFraming(level) === 'note'
        ? state.verdicts[0]
          ? 'Every note letter found a counted one to spend, so the note can be built.'
          : 'A note letter asked a cell that read 0, so the note falls short.'
        : level.demands.length === 1
          ? state.verdicts[0]
            ? 'Every letter of the word found a counted one to spend, so the word fits inside the text.'
            : 'A letter of the word asked a cell that read 0, so the word does not fit inside the text.'
          : `${fit} of ${countLabel(level.demands.length, 'word')} fit inside the text, each checked against the full tally.`;
  } else if (level.mode === 'unique') {
    outcome =
      state.answer === -1
        ? 'No cell read 1 on the way through, so the answer is -1.'
        : `Index ${state.answer} (${level.source[state.answer!]}) was the first letter whose cell read 1.`;
  } else if (level.mode === 'buckets') {
    outcome = `Top ${level.k} by count: ${state.emitted.join(', ')} — read straight off the buckets, no sort of the keys.`;
  } else if (level.mode === 'mode') {
    outcome = `Mode cost ${keys[state.picked ?? 0]} — ${state.emitted.length === 1 ? 'book' : 'books'} ${state.emitted.join(', ')} ${state.emitted.length === 1 ? 'was' : 'were'} collected on the second walk of the shelf.`;
  } else {
    outcome = `Out: ${state.emitted.join('')} — the order's letters first, each by its count, then the rack's leftovers.`;
  }

  return (
    <DojoGameOutcome
      game={game}
      titles={STAR_TITLES}
      actionsLabel={countLabel(actions, 'action')}
      tip={
        <>
          Three stars means no refused keys: touch the cell the rail names, read a cell before you
          spend it, and let the count decide every e and x.
        </>
      }
      finale={<>Dojo complete — the frequency rack is yours now!</>}
    >
      <p className="mt-2.5 text-center text-sm text-ink2">{outcome}</p>
      <p className="mt-2.5 text-center text-sm text-ink2">
        {countLabel(counted, 'item')} were counted into the rack, and every second-pass step was a
        single O(1) read — {passes}
      </p>
    </DojoGameOutcome>
  );
}
