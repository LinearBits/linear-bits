import { defineRoute } from '@linearbits/sdk';
import { prefetchMemoryHubPage } from '@/shell/prefetchRouteChunks';
import { pageTitle } from '@/lib/seo/site';

/**
 * Consolidated Memory System hub:
 * - Tab 1 (`/learn/memory`, `/learn/memory/grammar/:chapterId`): Grammar & BigO City Cast
 * - Tab 2 (`/learn/memory/rooms`, `/learn/memory/rooms/:slug`, `#p/...`): Rooms & Scenes
 * - Tab 3 (`/learn/memory/worlds`, `/learn/memory/worlds/:worldId`): 2D Palaces & 3D Worlds
 * - Tab 4 (`/learn/memory/recall`, `/learn/memory/recall/:tabId`, `?view=alphabet`): Mind Maps & Alphabet
 */
export default defineRoute({
  id: 'learn-memory',
  path: '/learn/memory',
  label: 'Memory',
  title: 'Memory System — Grammar, Rooms, Worlds & Recall',
  load: () => prefetchMemoryHubPage().then((m) => ({ default: m.MemoryHubPage })),
  nested: true,
  catalog: true,
  sync: true,
  redirects: [
    { from: '/experiments/mind-map-atlas', to: '/recall', subtree: true },
    { from: '/erp/big-o-city', to: '/worlds/big-o-city', subtree: true },
    { from: '/erp/palaces', to: '/worlds', subtree: true },
    { from: '/code-to-pattern', to: '/code-to-pattern', subtree: true },
  ],
  flags: { keys: ['learn', 'memory_language'], feature: 'Memory System' },
  core: 'learn',
  analytics: 'memory_language',
  chrome: { sidebar: 'rail', sidebarHidden: true },
  nav: {
    items: ['memory'],
    navigators: { enterMemory: '', enterCodeToPattern: '/code-to-pattern' },
    learnMode: true,
  },
  seo: {
    index: {
      key: 'learn-memory',
      title: pageTitle('Memory system'),
      description:
        'Explore Memory Language grammar and BigO City, walk illustrated Memory House rooms, tour spatial worlds, and practice Mind Maps & Memory Alphabet.',
      summary:
        'Consolidated visual memory hub: Grammar & Cast, Rooms & Scenes, Spatial Worlds, and Mind Maps & Alphabet.',
      changefreq: 'weekly',
      priority: 0.9,
      section: 'learn',
    },
    disallow: [
      {
        path: '/code-to-pattern',
        reason: 'merged into /learn/memory/code-to-pattern',
      },
    ],
  },
  prefetch: { boot: 'learn-memory', bootSubtree: true },
  commands: [
    {
      id: 'nav:memory',
      title: 'Open Memory System',
      hint: 'route',
      keywords: [
        'memory',
        'grammar',
        'bigo city',
        'rooms',
        'house',
        'worlds',
        'palaces',
        'mind maps',
        'alphabet',
        'code to pattern',
        'pattern matcher',
        'snippet',
      ],
    },
    {
      id: 'nav:code-to-pattern',
      title: 'Code to Pattern',
      hint: 'action',
      to: '/code-to-pattern',
      keywords: [
        'code to pattern',
        'pattern matcher',
        'reverse lookup',
        'snippet',
        'detect pattern',
      ],
    },
  ],
});
