import { defineRoute } from '@linearbits/sdk';
import { prefetchDojoRouteRoot } from '@/shell/prefetchRouteChunks';
import { DOJO_HUB_TITLE } from './dojoHubCopy';
import { DOJO_HUB_LABEL, DOJO_PROMISE, DOJO_SUMMARY, pageTitle } from '@/lib/seo/site';

/**
 * `#g/vim/level-3` keeps `g/vim` as the tab identity, so every level of one game shares a tab.
 * The legacy standalone `/dojo` carries its hash over unchanged.
 */
export default defineRoute({
  id: 'dojo',
  path: '/learn/dojo',
  label: DOJO_HUB_LABEL,
  title: `${DOJO_HUB_TITLE} — algorithm arcade`,
  load: () => prefetchDojoRouteRoot().then((m) => ({ default: m.DojoRouteRoot })),
  nested: true,
  hashKeySegments: 2,
  redirects: [
    { from: '/dojo' },
    { from: '/dojo/duel', to: '/duel', subtree: true },
    { from: '/blindspot-test', to: '/quiz', subtree: true },
  ],
  flags: { keys: ['dojo'], feature: DOJO_HUB_TITLE },
  plan: { feature: 'games', wall: false },
  sync: true,
  core: 'dojo',
  analytics: 'dojo',
  chrome: { sidebar: 'immersive' },
  nav: {
    items: ['dojo'],
    navigators: {
      enterDojoDuel: '/duel',
      enterBlindspotTest: '/quiz',
    },
  },
  seo: {
    index: {
      key: 'learn-dojo',
      title: pageTitle(DOJO_HUB_LABEL),
      description: DOJO_PROMISE,
      summary: DOJO_SUMMARY,
      changefreq: 'weekly',
      priority: 0.7,
      section: 'learn',
    },
    disallow: [
      { path: '/dojo', reason: 'legacy alias of /learn/dojo, which is the indexable one' },
      { path: '/dojo/duel', reason: 'merged into /learn/dojo/duel' },
      { path: '/blindspot-test', reason: 'merged into /learn/dojo/quiz' },
    ],
  },
  prefetch: { boot: 'dojo' },
  commands: [
    {
      id: 'nav:dojo-duel',
      title: 'Dojo Duel',
      hint: 'action',
      to: '/duel',
      keywords: ['duel', 'solo', 'bot', 'speed', 'arena', 'dojo duel'],
    },
    {
      id: 'nav:blindspot-test',
      title: 'Algorithm Recall Quiz',
      hint: 'action',
      to: '/quiz',
      keywords: ['blindspot', 'quiz', 'diagnostic', 'test', 'weakness', 'invariants'],
    },
  ],
});
