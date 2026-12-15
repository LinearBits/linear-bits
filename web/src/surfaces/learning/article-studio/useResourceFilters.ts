import { useState } from 'react';
import { RESOURCE_LANES, type ResourceLaneId } from './freeResources';
import { readQueryParam, writeQueryParams } from './viewerHooks';

/**
 * The search and shelf filters live in the address (?search=…&shelf=…&github=1&archived=1),
 * so a reload or a shared link opens the same view.
 */
export function useResourceFilters() {
  const [query, setQueryState] = useState(() => readQueryParam('search') ?? '');
  const [lane, setLaneState] = useState<ResourceLaneId | 'all'>(
    () => RESOURCE_LANES.find((item) => item.id === readQueryParam('shelf'))?.id ?? 'all',
  );
  const [githubOnly, setGithubOnlyState] = useState(() => readQueryParam('github') === '1');
  const [showArchived, setShowArchivedState] = useState(() => readQueryParam('archived') === '1');
  const setQuery = (next: string) => {
    setQueryState(next);
    writeQueryParams({ search: next.trim() ? next : null });
  };
  const setLane = (next: ResourceLaneId | 'all') => {
    setLaneState(next);
    writeQueryParams({ shelf: next === 'all' ? null : next });
  };
  const setGithubOnly = (next: boolean) => {
    setGithubOnlyState(next);
    writeQueryParams({ github: next ? '1' : null });
  };
  const setShowArchived = (next: boolean) => {
    setShowArchivedState(next);
    writeQueryParams({ archived: next ? '1' : null });
  };
  const narrowed = query !== '' || lane !== 'all' || githubOnly || showArchived;
  const clearFilters = () => {
    setQuery('');
    setLane('all');
    setGithubOnly(false);
    setShowArchived(false);
  };
  return {
    query,
    setQuery,
    lane,
    setLane,
    githubOnly,
    setGithubOnly,
    showArchived,
    setShowArchived,
    narrowed,
    clearFilters,
  };
}
