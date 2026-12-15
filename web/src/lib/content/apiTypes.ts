/**
 * The learner app's reads of the learning-content API (backend/internal/domains/learning/content).
 *
 * The shapes are generated from the Go structs (`@linearbits/shared/api/_generated`,
 * `npm --prefix web run build-api-types`). The catalog types here are
 * the index view, GET /api/content/catalog?view=index (Go `catalogIndexCourse`);
 * the admin console reads the full catalog through `@linearbits/shared/api/types`.
 */
import type {
  CatalogIndexCourse,
  CatalogIndexItem,
  CatalogIndexTopic,
} from '@linearbits/shared/api/_generated/content';
import type { ApiContentUnlockHint, OptionalOnRead, Without } from '@linearbits/shared/api/types';

export type {
  ApiContentProblem,
  ApiContentQuestion,
  ApiProblemAnimation,
} from '@linearbits/shared/api/types';

export interface ApiContentItem extends OptionalOnRead<
  Without<CatalogIndexItem, 'unlock'>,
  'curriculumRole' | 'requiredForCompletion' | 'skillIds' | 'learningObjectives'
> {
  unlock?: ApiContentUnlockHint;
}

interface ApiContentTopic extends OptionalOnRead<
  Without<CatalogIndexTopic, 'unlock' | 'items'>,
  'sortOrder'
> {
  unlock?: ApiContentUnlockHint;
  items: ApiContentItem[];
}

export interface ApiContentCourse extends OptionalOnRead<
  Without<CatalogIndexCourse, 'unlock' | 'topics'>,
  'sortOrder'
> {
  unlock?: ApiContentUnlockHint;
  topics: ApiContentTopic[];
  /** Not on the Go struct, so the API never sends it; courseDefsFromApi still reads it. */
  courseGroupId?: string;
}
