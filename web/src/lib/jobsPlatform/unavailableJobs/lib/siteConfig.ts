import type { JobsBoardSort, JobsBoardView } from '@linearbits/shared/api/usersApi';

export type ResolvedJobsSiteConfig = {
  extensionStores: Record<'chrome' | 'edge' | 'firefox' | 'safari', string>;
  defaultView: JobsBoardView;
  defaultSort: JobsBoardSort;
};

export const JOBS_BOARD_SORTS: readonly JobsBoardSort[] = [];
export const DEFAULT_JOBS_SITE_CONFIG: Readonly<ResolvedJobsSiteConfig> = {
  extensionStores: { chrome: '', edge: '', firefox: '', safari: '' },
  defaultView: 'list',
  defaultSort: 'fresh',
};

export function normalizeJobsSiteConfig(_raw: unknown, _origin?: string): ResolvedJobsSiteConfig {
  return {
    ...DEFAULT_JOBS_SITE_CONFIG,
    extensionStores: { ...DEFAULT_JOBS_SITE_CONFIG.extensionStores },
  };
}
