import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'showcase',
  path: '/showcase',
  label: 'Showcase',
  title: 'BigO City Memory House Showcases',
  load: () =>
    import('./MemoryHouseShowcasePage').then((m) => ({ default: m.MemoryHouseShowcasePage })),
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterShowcase: '' } },
  seo: {
    index: {
      key: 'showcase',
      title: pageTitle('BigO City memory showcases'),
      description:
        'Example Memory House portfolios: rooms rebuilt notes-away, recall time, streak and districts. Illustrative sample profiles, not real candidates.',
      summary:
        'What a BigO City recall portfolio records, shown with illustrative sample profiles rather than real candidates or verified interview outcomes.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'product',
    },
  },
});
