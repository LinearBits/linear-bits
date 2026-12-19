/** `imp-<n>-<slug>`, `prep-<category>-<slug>`, and `<slug>-core` are the catalog's id schemes. */
const ID_PREFIX = /^(?:imp-\d+-|prep-[a-z]+-)/;
const ID_SUFFIX = /-core$/i;
const ROMAN = /^(?:i{1,3}|iv|vi{0,3}|ix|x)$/;
const ACRONYM =
  /^(?:lru|lfu|bst|bfs|dfs|lca|dp|sql|api|url|ip|json|ttl|rpc|jwt|sso|cidr|dns|http|tcp|udp)$/i;

/**
 * Readable stand-in for a plan item the catalog cannot resolve right now
 * (for example, an item removed after the plan was saved). The raw id is
 * still the key everywhere else; this only decides
 * what the learner reads in the row. `prep-arrays-two-sum` → "Two sum",
 * `imp-29-combination-sum-ii` → "Combination sum II",
 * `lru-cache-core` → "LRU cache".
 */
export function planItemFallbackTitle(id: string): string {
  const words = id
    .replace(ID_PREFIX, '')
    .replace(ID_SUFFIX, '')
    .split('-')
    .filter(Boolean)
    .map((word) => (ROMAN.test(word) || ACRONYM.test(word) ? word.toUpperCase() : word));
  const first = words[0];
  if (!first) return id;
  const head =
    first === first.toUpperCase() ? first : first.charAt(0).toUpperCase() + first.slice(1);
  return [head, ...words.slice(1)].join(' ');
}
