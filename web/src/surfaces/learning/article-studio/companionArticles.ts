import { THREE_SUM_AND_BFS_COMPANION_ARTICLES } from './companionThreeSumBfsArticles';
import { TWO_SUM_COMPANION_ARTICLES } from './companionTwoSumArticles';
import type { Article } from './types';

/** Problem companion articles, kept as block-editor documents like every other article. */
export const STUDIO_COMPANION_ARTICLES: readonly Article[] = [
  ...TWO_SUM_COMPANION_ARTICLES,
  ...THREE_SUM_AND_BFS_COMPANION_ARTICLES,
];
