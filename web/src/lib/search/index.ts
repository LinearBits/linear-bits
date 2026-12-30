export type { SearchHitKind, SearchDocument, SearchHit, SearchSection } from './types';

export { parseSearchTerms, scoreDocument, matchesSearchFields } from './score';
export {
  createFuzzySearchIndex,
  type FuzzySearchIndex,
  type FuzzySearchOptions,
} from './fuzzyIndex';

export {
  isUnifiedServerHit,
  serverHitToSearchHit,
  mergeSearchSections,
  flattenSearchSections,
} from './merge';
