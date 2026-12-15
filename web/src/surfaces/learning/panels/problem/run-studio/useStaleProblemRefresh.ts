import { useCallback } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { refreshContentProblem } from '@/platform/api/queries/contentQueries';

/**
 * Reload a problem the server says changed (a stale content version): its
 * payload and the catalog row its content version comes from.
 */
export function useStaleProblemRefresh(item: { id: string; pluginId?: string }): () => void {
  const { refresh } = useCatalog();
  const problemId = problemContentIdForItem(item);
  return useCallback(() => {
    void refreshContentProblem(problemId);
    void refresh();
  }, [problemId, refresh]);
}
