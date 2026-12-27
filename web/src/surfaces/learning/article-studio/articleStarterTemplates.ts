import type { TemplateGalleryCategory } from '@linearbits/shared/templates/ui';
import type { ArticleTemplate } from './templates/articleTemplateModel';
import { BUILD_STRUCTURES } from './templates/structuresBuild';
import { EVIDENCE_STRUCTURES } from './templates/structuresEvidence';
import { EXPLAIN_STRUCTURES } from './templates/structuresExplain';
import { STORY_STRUCTURES } from './templates/structuresStory';

export const ARTICLE_TEMPLATE_CATEGORIES: readonly TemplateGalleryCategory[] = [
  { id: 'explain', label: 'Explain' },
  { id: 'build', label: 'Examples and code' },
  { id: 'evidence', label: 'Research' },
  { id: 'story', label: 'Stories' },
  { id: 'practice', label: 'Practice' },
];

/** Whole articles to start from: a route of rooms with writing notes, not finished prose. */
export const ARTICLE_TEMPLATES: readonly ArticleTemplate[] = [
  ...EXPLAIN_STRUCTURES,
  ...BUILD_STRUCTURES,
  ...EVIDENCE_STRUCTURES,
  ...STORY_STRUCTURES,
];
