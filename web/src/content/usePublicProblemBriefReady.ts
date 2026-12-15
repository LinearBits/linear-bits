import { useEffect, useState } from 'react';
import type { Item } from './types';
import { preloadAllPublicProblemBriefs, preloadPublicProblemBrief } from './loadProblemBrief';

/**
 * Runtime `briefFor` reads only public-brief shards already in memory. This
 * returns false until the shards for `target` (one item, or `'all'`) have
 * loaded, so a memo keyed on it re-derives the brief once they land.
 */
export function usePublicProblemBriefReady(target: Item | 'all' | null | undefined): boolean {
  const [readyFor, setReadyFor] = useState<Item | 'all' | null>(null);
  useEffect(() => {
    if (!target) return;
    let cancelled = false;
    const load =
      target === 'all' ? preloadAllPublicProblemBriefs() : preloadPublicProblemBrief(target);
    load.then(
      () => {
        if (!cancelled) setReadyFor(target);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [target]);
  return target != null && readyFor === target;
}
