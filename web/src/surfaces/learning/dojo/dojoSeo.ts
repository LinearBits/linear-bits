/**
 * Pure SEO builders for `/learn/dojo` and its open practice tabs
 * (`/learn/dojo/duel` and `/learn/dojo/quiz`), shared by `DojoHubPage` and
 * `build-seo-assets.mts` so 301s from `/dojo/duel` and `/blindspot-test` land
 * on self-canonical, indexable pages.
 */
import type { DojoTab } from '@/lib/navigation/dojoRoute';
import type { PageSeoOptions } from '@/lib/seo/pageSeoOptions';
import { DOJO_HUB_BREADCRUMB, DOJO_HUB_TITLE } from '@/lib/seo/dojoHubCopy';
import {
  breadcrumbNode,
  itemListNode,
  learningResourceNode,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';

export const DOJO_DUEL_PATH = '/learn/dojo/duel';
export const DOJO_QUIZ_PATH = '/learn/dojo/quiz';

export const DOJO_TAB_SEO: Readonly<
  Record<
    Exclude<DojoTab, 'arcade'>,
    {
      readonly path: string;
      readonly label: string;
      readonly title: string;
      readonly description: string;
      readonly summary: string;
      readonly teaches: string;
    }
  >
> = {
  duel: {
    path: DOJO_DUEL_PATH,
    label: 'Dojo Duel',
    title: pageTitle('Dojo Duel'),
    description:
      'Race the clock in 30-second coding pattern duels. Pick the right invariant move across two pointers, sliding window, binary search, and prefix sum.',
    summary:
      'Timed 30-second solo coding-pattern duels against a practice bot across core interview invariants.',
    teaches: 'Rapidly choosing the correct algorithm invariant move under time pressure',
  },
  quiz: {
    path: DOJO_QUIZ_PATH,
    label: 'Algorithm Recall Quiz',
    title: pageTitle('Algorithm Recall Quiz'),
    description:
      'Test whether you can pick the right algorithm invariant under pressure and jump straight to the matching BigO City Memory Room for each pattern.',
    summary:
      'Diagnostic coding-pattern recall quiz that pinpoints invariant blind spots and links back to Memory Rooms.',
    teaches: 'Diagnosing weak spots in coding-interview pattern recall and invariant reasoning',
  },
};

export function buildDojoSeo(input: {
  origin: string;
  route: SeoRoute;
  tab: DojoTab;
  games: readonly { readonly title: string; readonly tagline: string }[];
  accessibleForFree?: boolean;
}): PageSeoOptions {
  const { origin, route, tab, games, accessibleForFree } = input;
  if (tab === 'arcade') {
    return {
      title: route.title,
      description: route.description,
      path: route.path,
      robots: 'index,follow',
      structuredData: [
        webPageNode(origin, {
          path: route.path,
          name: route.title,
          description: route.description,
          breadcrumb: DOJO_HUB_BREADCRUMB,
        }),
        breadcrumbNode(origin, route.path, DOJO_HUB_BREADCRUMB),
        learningResourceNode(origin, {
          path: route.path,
          name: DOJO_HUB_TITLE,
          description: route.description,
          teaches: 'Recognizing coding patterns and choosing the next step under time pressure',
          ...(accessibleForFree === true ? { accessibleForFree: true } : {}),
        }),
        itemListNode(
          origin,
          route.path,
          DOJO_HUB_TITLE,
          games.map((game) => ({
            name: game.title,
            description: game.tagline,
          })),
        ),
      ],
    };
  }

  const meta = DOJO_TAB_SEO[tab];
  const trail = [...DOJO_HUB_BREADCRUMB, { name: meta.label, path: meta.path }];
  return {
    title: meta.title,
    description: meta.description,
    path: meta.path,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, {
        path: meta.path,
        name: meta.title,
        description: meta.description,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, meta.path, trail),
      learningResourceNode(origin, {
        path: meta.path,
        name: meta.label,
        description: meta.description,
        teaches: meta.teaches,
        accessibleForFree: true,
      }),
    ],
  };
}
