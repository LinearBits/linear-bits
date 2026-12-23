import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Item } from './types';
import { preloadAllPublicProblemBriefs, preloadPublicProblemBrief } from './loadProblemBrief';

/**
 * Runtime `briefFor` reads only public-brief shards already in memory. This
 * returns false until the shards for `target` (one item, or `'all'`) have
 * loaded, so a memo keyed on it re-derives the brief once they land.
 */
export function usePublicProblemBriefReady(target: Item | 'all' | null | undefined): boolean {
  const runtime = useAppRuntime();
  const targetKey = !target ? null : target === 'all' ? 'all' : target.id;
  const query = useQuery(
    {
      queryKey: ['public-problem-brief-ready', targetKey],
      queryFn: async () => {
        if (!target) return false;
        await (target === 'all'
          ? preloadAllPublicProblemBriefs(runtime)
          : preloadPublicProblemBrief(target, runtime));
        return true;
      },
      enabled: target != null,
      staleTime: Infinity,
    },
    runtime.queryClient,
  );
  return target != null && query.data === true;
}
