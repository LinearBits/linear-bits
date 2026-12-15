import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'big-o-atlas',
  path: '/big-o-atlas',
  label: 'BigO Atlas',
  title: 'BigO City Transit Atlas',
  load: () => import('./BigOTransitAtlasPage').then((m) => ({ default: m.BigOTransitAtlasPage })),
  analytics: 'learning_map',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterBigOAtlas: '' } },
  seo: {
    index: {
      key: 'big-o-atlas',
      title: pageTitle('BigO City transit atlas — complexity subway map'),
      description:
        'Interactive subway map of Big-O lines running across BigO City districts, with the memory room for each pattern.',
      summary: 'Visual transit subway map of algorithmic complexities and memory rooms.',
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
