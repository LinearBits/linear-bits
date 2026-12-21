import { memoizedImport } from '@/shell/memoizedImport';

export const loadGlobalSearch = memoizedImport(() => import('./GlobalSearch'));

export function warmGlobalSearch(): void {
  void loadGlobalSearch();
}
