import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'dojo-duel',
  path: '/dojo/duel',
  label: 'Dojo Duel',
  title: 'Dojo Duel',
  load: () => import('./DojoDuelArena').then((m) => ({ default: m.DojoDuelArena })),
  analytics: 'dojo',
  chrome: { sidebar: 'immersive', tabs: false },
  nav: { navigators: { enterDojoDuel: '' } },
  seo: {
    index: {
      key: 'dojo-duel',
      title: pageTitle('Dojo duel against a practice bot'),
      description:
        'Play a timed round against a practice bot. Choose the next line of code for each algorithm and compare your scores.',
      summary: 'A timed coding practice game against a bot.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
  commands: [
    {
      id: 'nav:dojo-duel',
      title: 'Dojo Duel',
      hint: 'action',
      keywords: ['duel', 'solo', 'bot', 'speed', 'arena', 'dojo duel'],
    },
  ],
});
