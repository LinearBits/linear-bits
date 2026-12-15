import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'spaced-repetition',
  path: '/spaced-repetition',
  label: 'Spaced repetition',
  title: 'Spaced repetition for coding interviews',
  load: () => import('./GuidePage').then((m) => ({ default: m.SpacedRepetitionPage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'spaced-repetition',
      title: pageTitle('Spaced repetition for interviews'),
      description:
        'Interview prep that plans for forgetting: retrieve a pattern later today, then in days, then in weeks — not another list you restart every Monday.',
      summary:
        'How LinearBits uses a spaced ladder on memory rooms so a two-to-eight-week interview window reviews what you already solved.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
