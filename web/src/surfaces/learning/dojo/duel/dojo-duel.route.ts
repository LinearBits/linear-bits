import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'dojo-duel',
  path: '/dojo/duel',
  label: 'Dojo Duel',
  title: 'Memory Dojo Duel vs a bot',
  load: () => import('./DojoDuelArena').then((m) => ({ default: m.DojoDuelArena })),
  analytics: 'dojo',
  chrome: { sidebar: 'immersive', tabs: false },
  nav: { navigators: { enterDojoDuel: '' } },
  seo: {
    index: {
      key: 'dojo-duel',
      title: pageTitle('Memory Dojo duel — solo drill against a bot'),
      description:
        'A 30-second solo drill: pick the right invariant move for each algorithm pattern while a practice bot racks up points at random.',
      summary: 'Solo algorithm invariant recall drill against a practice bot.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
  commands: [
    {
      id: 'nav:dojo-duel',
      title: 'Memory Dojo Duel (vs bot)',
      hint: 'action',
      keywords: ['duel', 'solo', 'bot', 'speed', 'arena', 'dojo duel'],
    },
  ],
});
