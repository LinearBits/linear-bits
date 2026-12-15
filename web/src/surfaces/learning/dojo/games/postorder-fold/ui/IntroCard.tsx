import { DojoGameIntro } from '@/surfaces/learning/dojo/ui/DojoGameCards';
import type { FoldLevel, FoldMode } from '../engine/fold';
import { useFoldGame } from '../PostorderFoldGameProvider';

/**
 * The keys this fold actually answers to: the naming key follows the arity,
 * and the −1 flag and the global bump appear only on the folds that have them,
 * so the dock never advertises a key the engine refuses.
 */
export function keyLegendFor(level: Pick<FoldLevel, 'mode' | 'arity'>): [string, string][] {
  const nameKey = level.arity === 'binary' ? 'h / l' : '1-4';
  const which = level.arity === 'binary' ? 'the left or right child' : 'a child by number';
  const name: [string, string] =
    level.mode === 'sum'
      ? [nameKey, `pull ${which}'s total into the ledger`]
      : [nameKey, `name ${which} — the tallest: the return is 1 + its height`];
  const back: [string, string] =
    level.mode === 'sum'
      ? ['↵', 'return: a leaf’s own value, or val + the ledger once every term is in']
      : ['↵', `return the base case at a leaf: ${level.mode === 'leaves' ? 0 : 1}`];
  return [
    ['d', 'call into the next child that has not returned'],
    name,
    back,
    ...(level.mode === 'balanced'
      ? [['-', 'return −1, the balance flag'] as [string, string]]
      : []),
    ...(level.mode === 'diameter'
      ? [['b', 'bump the global best with L + R'] as [string, string]]
      : []),
    ['esc', 'restart the level'],
  ];
}

/** What each fold actually asks for at a node, so the briefing never promises a key it refuses. */
const MODE_DETAIL: Record<FoldMode, string> = {
  height:
    'At a leaf ↵ returns 1. At a parent, once every child is home, name the tallest with h or l (1–4 on an N-ary tree): that returns 1 + its height and pops you back to the parent.',
  sum: 'At a leaf ↵ returns its value. At a parent, pull each returned child in with h or l, then ↵ returns val + the ledger. A nil child has no term.',
  balanced:
    'Same as height, with one more return: - returns −1 when |L − R| > 1 or when any child already came back −1 — and once a −1 is home, nothing else may be called.',
  diameter:
    'Same as height, with one more key: when L + R beats best, press b before returning; when it does not, do not. best is the diameter; the return is still 1 + max.',
  leaves:
    'Height with a different base: ↵ returns 0 at a leaf, and a parent returns 1 + its tallest child. The number a node returns is the round it falls in.',
};

export function IntroCard() {
  const game = useFoldGame();
  const { level } = game;

  return <DojoGameIntro game={game} keys={keyLegendFor(level)} detail={MODE_DETAIL[level.mode]} />;
}
