import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'blindspot-test',
  path: '/blindspot-test',
  label: 'Algorithm Recall Quiz',
  title: 'Algorithm Recall Quiz',
  load: () => import('./BlindspotQuiz').then((m) => ({ default: m.BlindspotQuiz })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterBlindspotTest: '' } },
  seo: {
    index: {
      key: 'blindspot-test',
      title: pageTitle('Algorithm recall quiz'),
      description:
        'Choose the next step in five coding problems. Get an explanation after each answer and see which topics to review.',
      summary: 'A short quiz on pointers, sliding windows, stacks, prefix sums and cycles.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:blindspot-test',
      title: 'Algorithm Recall Quiz',
      hint: 'action',
      keywords: ['blindspot', 'quiz', 'diagnostic', 'test', 'weakness', 'invariants'],
    },
  ],
});
