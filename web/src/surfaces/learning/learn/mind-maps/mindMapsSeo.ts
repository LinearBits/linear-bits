/**
 * SEO for the mind-map deck: the hub at `/learn/mind-maps` (which shows the
 * default map) and one page per map at `/learn/mind-maps/{tabId}`.
 *
 * Every map used to share the hub's description, so thirty indexable URLs told
 * a search engine the same thing. Each map now describes itself from its own
 * core idea and branches — the same words the crawler shell renders — and the
 * hub keeps the route table's metadata.
 *
 * Pure so the page and scripts/generators/build-seo-assets.mts share it.
 */
import type { UsePageSeoOptions } from '@/hooks/useDocumentTitle';
import { MIND_MAPS_PROMISE } from '@/lib/seo/site';
import {
  breadcrumbNode,
  itemListNode,
  learningResourceNode,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';
import {
  DEFAULT_MIND_MAP_ATLAS_TAB_ID,
  MIND_MAP_ATLAS_TABS,
  type MindMapAtlasTab,
  type MindMapAtlasTabId,
} from './mindMapAtlasData';

export const MIND_MAPS_HUB_PATH = '/learn/memory/recall';

/**
 * Every map's own URL — the default map included. The hub at `/learn/memory/recall`
 * shows the grid and opens each map at `/learn/memory/recall/{tabId}`.
 */
export function mindMapPath(_route: SeoRoute, tabId: MindMapAtlasTabId): string {
  return `${MIND_MAPS_HUB_PATH}/${tabId}`;
}

/** Under the ~160-character snippet budget, built from the map's own content. */
function mindMapDescription(tab: MindMapAtlasTab): string {
  const hooks = tab.branches.map((branch) => branch.hook.toLowerCase()).join(', ');
  const full = `${tab.title} mind map: ${tab.core} Four branches — ${hooks} — with the signal, the move, and example problems.`;
  if (full.length <= 160) return full;
  const short = `${tab.title} mind map: ${tab.core}`;
  return short.length <= 160 ? short : `${short.slice(0, 157).trimEnd()}…`;
}

export function buildMindMapsSeo(input: {
  origin: string;
  route: SeoRoute;
  tab: MindMapAtlasTab;
  /** The `/learn/memory/recall` hub URL. */
  hub?: boolean;
}): UsePageSeoOptions {
  const { origin, route, tab } = input;
  const hub = input.hub === true && tab.id === DEFAULT_MIND_MAP_ATLAS_TAB_ID;
  const path = hub ? MIND_MAPS_HUB_PATH : mindMapPath(route, tab.id);
  const title = hub ? pageTitle('Mind maps & Memory alphabet') : pageTitle(`${tab.title} mind map`);
  const description = hub ? MIND_MAPS_PROMISE : mindMapDescription(tab);
  const trail = hub
    ? [{ name: 'Mind maps', path }]
    : [
        { name: 'Mind maps', path: MIND_MAPS_HUB_PATH },
        { name: tab.title, path },
      ];
  return {
    title,
    description,
    path,
    robots: 'index,follow',
    structuredData: [
      webPageNode(origin, { path, name: title, description, breadcrumb: trail }),
      breadcrumbNode(origin, path, trail),
      learningResourceNode(origin, {
        path,
        name: `${tab.title} mind map`,
        description: mindMapDescription(tab),
        teaches: tab.title,
        accessibleForFree: true,
      }),
      ...(hub
        ? [
            itemListNode(
              origin,
              route.path,
              'Algorithm and data-structure mind maps',
              MIND_MAP_ATLAS_TABS.map((entry) => ({
                name: `${entry.title} mind map`,
                path: mindMapPath(route, entry.id),
                description: entry.core,
              })),
            ),
          ]
        : []),
    ],
  };
}
