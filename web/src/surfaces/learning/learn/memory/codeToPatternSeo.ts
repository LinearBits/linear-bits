/**
 * Pure SEO builder for `/learn/memory/code-to-pattern`, shared by
 * `MemoryHubPage` and `build-seo-assets.mts` so cold HTML, redirects from
 * `/code-to-pattern`, and hydrated metadata stay aligned.
 */
import type { PageSeoOptions } from '@/lib/seo/pageSeoOptions';
import {
  breadcrumbNode,
  learningResourceNode,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';

export const CODE_TO_PATTERN_PATH = '/learn/memory/code-to-pattern';
export const CODE_TO_PATTERN_TITLE = pageTitle('Code to Pattern');
export const CODE_TO_PATTERN_DESCRIPTION =
  'Paste a code snippet to identify likely algorithm patterns, complexity cues, and matching BigO City Memory Rooms to practice next.';

export function buildCodeToPatternSeo(input: { origin: string; route: SeoRoute }): PageSeoOptions {
  const { origin, route } = input;
  const trail = [
    { name: 'Memory system', path: route.path },
    { name: 'Code to Pattern', path: CODE_TO_PATTERN_PATH },
  ];
  return {
    title: CODE_TO_PATTERN_TITLE,
    description: CODE_TO_PATTERN_DESCRIPTION,
    path: CODE_TO_PATTERN_PATH,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, {
        path: CODE_TO_PATTERN_PATH,
        name: CODE_TO_PATTERN_TITLE,
        description: CODE_TO_PATTERN_DESCRIPTION,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, CODE_TO_PATTERN_PATH, trail),
      learningResourceNode(origin, {
        path: CODE_TO_PATTERN_PATH,
        name: 'Code to Pattern',
        description: CODE_TO_PATTERN_DESCRIPTION,
        teaches: 'Mapping unfamiliar code snippets back to core algorithm patterns',
        accessibleForFree: true,
      }),
    ],
  };
}
