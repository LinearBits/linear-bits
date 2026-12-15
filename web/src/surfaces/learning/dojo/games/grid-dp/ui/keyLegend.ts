import { legalKeys, type WeaveKey, type WeaveLevel } from '../engine/weave';

/** What each control does, said in the words of the recurrence it answers. */
const KEY_HINT: Record<WeaveKey, string> = {
  d: 'weave from the up-left neighbour',
  u: 'weave from the neighbour above',
  l: 'weave from the neighbour to the left',
  m: 'combine the neighbours the recurrence reads',
  z: 'a blocked square or an empty tile is 0',
};

/**
 * The controls list for one floor — its legal keys, then the restart key.
 *
 * A floor advertises only the keys it accepts: a counting floor runs `m` (and
 * `z` where it holds a hole) and refuses the other three, so listing them would
 * charge the player an action and a star for pressing what the intro taught.
 */
export function keyLegendFor(level: WeaveLevel): [string, string][] {
  const keys: [string, string][] = legalKeys(level).map((key) => [key, KEY_HINT[key]]);
  return [...keys, ['esc', 'restart the level']];
}
