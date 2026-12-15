import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'blindspot-test',
  path: '/blindspot-test',
  label: 'Blindspot Test',
  title: 'Algorithm Recall Blindspot Diagnostic',
  load: () => import('./BlindspotQuiz').then((m) => ({ default: m.BlindspotQuiz })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterBlindspotTest: '' } },
  seo: {
    index: {
      key: 'blindspot-test',
      title: pageTitle('Algorithm recall blindspot diagnostic'),
      description:
        'Test your spatial algorithm retention under pressure. Diagnose pattern blindspots across two pointers, sliding window, and monotonic stacks before interview day.',
      summary:
        'Interactive diagnostic test measuring algorithm invariant retention and spatial recall decay curves.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:blindspot-test',
      title: 'Take Blindspot Diagnostic',
      hint: 'action',
      keywords: ['blindspot', 'quiz', 'diagnostic', 'test', 'weakness', 'invariants'],
    },
  ],
});
