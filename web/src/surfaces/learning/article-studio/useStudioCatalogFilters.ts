import { useState } from 'react';
import { STUDIO_CATALOG_FILTERS, type StudioCatalogFilter } from './studioCatalog';
import { readQueryParam, writeQueryParams } from './viewerHooks';

export function useStudioCatalogFilters() {
  const [statusFilter, setStatusFilterState] = useState<StudioCatalogFilter>(
    () => STUDIO_CATALOG_FILTERS.find((id) => id === readQueryParam('status')) ?? 'all',
  );
  const [searchQuery, setSearchQueryState] = useState(() => readQueryParam('q') ?? '');
  const setStatusFilter = (next: StudioCatalogFilter) => {
    setStatusFilterState(next);
    writeQueryParams({ status: next === 'all' ? null : next });
  };
  const setSearchQuery = (next: string) => {
    setSearchQueryState(next);
    writeQueryParams({ q: next.trim() ? next : null });
  };
  return { statusFilter, setStatusFilter, searchQuery, setSearchQuery };
}
