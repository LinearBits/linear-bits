/** `imp-<n>-<slug>` and `prep-<category>-<slug>` are the catalog's two id schemes. */
const ID_PREFIX = /^(?:imp-\d+-|prep-[a-z]+-)/;
const ROMAN = /^(?:i{1,3}|iv|vi{0,3}|ix|x)$/;

/**
 * Readable stand-in for a plan item the catalog cannot resolve right now
 * (for example, an item removed after the plan was saved). The raw id is
 * still the key everywhere else; this only decides
 * what the learner reads in the row. `prep-arrays-two-sum` → "Two sum",
 * `imp-29-combination-sum-ii` → "Combination sum II".
 */
export function planItemFallbackTitle(id: string): string {
  const words = id
    .replace(ID_PREFIX, '')
    .split('-')
    .filter(Boolean)
    .map((word) => (ROMAN.test(word) ? word.toUpperCase() : word));
  const first = words[0];
  if (!first) return id;
  const head =
    first === first.toUpperCase() ? first : first.charAt(0).toUpperCase() + first.slice(1);
  return [head, ...words.slice(1)].join(' ');
}
