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
        'Plan when to revisit coding problems, adjust the time between attempts and fit practice around an interview date.',
      summary: 'A flexible review schedule for coding problems you have already solved.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
