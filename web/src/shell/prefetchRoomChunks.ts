/**
 * Room-page warmers with no route-table imports, so a page the route table
 * itself prefetches (the public problem room) can warm the Memory House and
 * the catalog provider without an import cycle back through
 * `prefetchRouteChunks.ts`.
 */
import { memoizedImport } from './memoizedImport';

export const prefetchCatalogProvider = memoizedImport(
  () => import('@/surfaces/learning/content/CatalogProvider'),
);
export { prefetchMemoryRoomsPage } from './memoryLanguageChunks';
