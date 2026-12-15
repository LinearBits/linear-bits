import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'big-o-atlas',
  path: '/big-o-atlas',
  label: 'BigO City Transit Atlas',
  title: 'BigO City Transit Atlas',
  load: () => import('./BigOTransitAtlasPage').then((m) => ({ default: m.BigOTransitAtlasPage })),
  analytics: 'learning_map',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterBigOAtlas: '' } },
  seo: {
    index: {
      key: 'big-o-atlas',
      title: pageTitle('BigO City transit atlas'),
      description:
        'Explore BigO City by time complexity. Choose a station to compare how much time and space different algorithms need.',
      summary: 'A transit map of algorithm examples grouped by time complexity.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:big-o-atlas',
      title: 'BigO City Transit Atlas',
      hint: 'action',
      keywords: ['atlas', 'transit', 'subway', 'complexity', 'big o', 'districts', 'map'],
    },
  ],
});
