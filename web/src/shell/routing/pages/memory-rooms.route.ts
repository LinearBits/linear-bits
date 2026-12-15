import { defineRoute } from '@linearbits/sdk';
import { prefetchMemoryRoomsPage } from '@/shell/prefetchRouteChunks';
import { MEMORY_HOUSE_PROMISE, pageTitle } from '@/lib/seo/site';

/**
 * The Memory House (Memory Language suite). Deep links (`#p/{id}`, `#p/{id}/vs/{other}`,
 * `#p/{id}/code`) live in the hash, so the page is not nested. It paints room art, the
 * entitlement-gated content the Scene Book sells: its own surface toggle under the Learn kill
 * switch, and the Problem Scenes plan wall (each room of a Pro problem still follows that
 * problem's own access). The walk is ordered by the catalog and annotated with learner
 * progress, so account sync must land first.
 */
export default defineRoute({
  id: 'memory-rooms',
  path: '/learn/memory-rooms',
  label: 'Memory House',
  title: 'Memory House — walkable rooms',
  load: () => prefetchMemoryRoomsPage().then((m) => ({ default: m.MemoryRoomsPage })),
  flags: { keys: ['learn', 'memory_rooms'], feature: 'Memory House' },
  plan: 'problem_scenes',
  sync: true,
  core: 'learn',
  analytics: 'memory_rooms',
  chrome: { sidebar: 'rail', sidebarHidden: true },
  nav: { items: ['memory-rooms'] },
  seo: {
    index: {
      key: 'learn-memory-rooms',
      title: pageTitle('Memory House'),
      description: MEMORY_HOUSE_PROMISE,
      summary:
        'The Memory House: explore algorithm patterns in illustrated rooms that are free to visit.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
  prefetch: { boot: 'memory-rooms' },
});
