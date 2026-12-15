/**
 * Public surface of global search.
 *
 * `openGlobalSearch` is deliberately not re-exported here: this barrel pulls in
 * the search dialog, which imports the workspace command palette, which needs
 * to trigger search. Importing it from `@/shell/search/searchEvents` — a leaf
 * with no imports of its own — is what keeps that from becoming a cycle.
 */
export { GlobalSearchDialog } from './GlobalSearch';
export { GlobalSearchHost } from './GlobalSearchHost';
export { SearchTrigger } from './SearchTrigger';
export { searchHitIcon } from './searchHitIcon';
