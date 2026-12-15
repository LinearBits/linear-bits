import { MEMORY_LANGUAGE_QUIZ_QUESTION_IDS } from './memoryLanguageQuizQuestionIds';
import { normalizeMemoryRoomModifier } from './roomSpec';

/**
 * How a room's cues name the memory language's own signs.
 *
 * A room speaks the grammar in its authored spelling ("counting", "visited");
 * the cipher and the City Decoder key the same signs by the showcase's names
 * ("frequency-counting", "beacon-long-arms"). These are the two bridges, kept
 * to strings so any surface can cross them without a decoder or quiz import.
 */

/** Normalised modifier name (see {@link normalizeMemoryRoomModifier}) → cipher art slug. */
export const MODIFIER_ART_SLUGS: Readonly<Record<string, string>> = {
  counting: 'frequency-counting',
  visited: 'visited-or-seen',
  'running total': 'running-total-or-prefix-accumulation',
  duplicates: 'duplicate-detection',
  sorting: 'sorting',
  partitioning: 'partitioning',
  reversal: 'reversal',
};

export function modifierArtSlug(name: string): string | null {
  // Own keys only: the name is free text, and `constructor` is on every object.
  const modifier = normalizeMemoryRoomModifier(name);
  return Object.hasOwn(MODIFIER_ART_SLUGS, modifier) ? MODIFIER_ART_SLUGS[modifier]! : null;
}

const QUESTION_IDS: ReadonlySet<string> = new Set(MEMORY_LANGUAGE_QUIZ_QUESTION_IDS);

/**
 * The City Decoder question that teaches a sign, by its art key.
 *
 * Most questions are named `<kind>-<id>`; the first chapters predate that and
 * carry the bare id (`beacon/two-windows` is `two-windows`).
 */
export function quizQuestionIdFor(artKey: string): string | null {
  const slash = artKey.indexOf('/');
  const candidates = [artKey.replace('/', '-'), slash === -1 ? artKey : artKey.slice(slash + 1)];
  return candidates.find((id) => QUESTION_IDS.has(id)) ?? null;
}
