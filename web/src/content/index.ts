export { staticCatalog } from './staticCatalog';
export { catalog } from './catalogLive';
export type { Catalog } from './catalog';
export type * from './types';
export type { TrackId } from './taxonomy';
// Everything else lives behind its own subpath (e.g. `@/content/taxonomy`,
// `@/content/catalogLive`, `@/content/glossary`) so route chunks that only need
// the catalog stay lean and each module's importers are greppable.
