import { useEffect, useState } from 'react';
import { serviceApiUrl } from '@linearbits/shared/api';
import type { ActiveProductMode } from './productMode';

export interface AppCatalogEntry {
  readonly id: string;
  readonly mode: ActiveProductMode | 'core';
  readonly name: string;
  readonly label?: string;
  readonly description?: string;
  readonly href: string;
  readonly featureFlag?: string;
  readonly enabled?: boolean;
}

export const DEFAULT_APP_CATALOG: readonly AppCatalogEntry[] = [
  {
    id: 'learn',
    mode: 'learn',
    name: 'Learn',
    description: 'Courses, Studio, Memory Palaces',
    href: '/learn',
  },
  {
    id: 'jobs',
    mode: 'jobs',
    name: 'Jobs',
    description: 'Job search, tracker, and résumés',
    href: '/jobs',
    featureFlag: 'jobs',
  },
  {
    id: 'erp',
    mode: 'erp',
    name: 'Open ERP',
    description: 'Operations, finance, POS, and HR',
    href: '/erp/workspaces',
    featureFlag: 'erp',
  },
];

export function useAppCatalog(fetchImpl: typeof fetch = fetch): readonly AppCatalogEntry[] {
  const [entries, setEntries] = useState<readonly AppCatalogEntry[]>(DEFAULT_APP_CATALOG);

  useEffect(() => {
    const controller = new AbortController();
    void fetchImpl(serviceApiUrl('core', '/api/config/apps'), {
      headers: { Accept: 'application/json' },
      credentials: 'include',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as { apps?: AppCatalogEntry[] } | AppCatalogEntry[] | null;
        const list = Array.isArray(data) ? data : data?.apps;
        if (Array.isArray(list) && list.length > 0) {
          const normalized = list
            .filter((entry) => entry && entry.enabled !== false && entry.href)
            .map((entry) => ({
              ...entry,
              name: entry.name || entry.label || entry.id,
            }));
          if (normalized.length > 0) setEntries(normalized);
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [fetchImpl]);

  return entries;
}
