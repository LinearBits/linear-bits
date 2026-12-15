export type { SearchHitKind, SearchDocument, SearchHit, SearchSection } from './types';

export { parseSearchTerms, scoreDocument, matchesSearchFields } from './score';

export {
  isUnifiedServerHit,
  serverHitToSearchHit,
  mergeSearchSections,
  flattenSearchSections,
} from './merge';
