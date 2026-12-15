import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'why-you-blank',
  path: '/why-you-blank',
  label: 'Why You Blank',
  title: 'Why You Blank on Coding Problems',
  load: () => import('./WhyYouBlankPage').then((m) => ({ default: m.WhyYouBlankPage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterWhyYouBlank: '' } },
  seo: {
    index: {
      key: 'why-you-blank',
      title: pageTitle('Why you blank on coding problems'),
      description:
        'Stuck on a problem you solved before? Work through five coding examples and practice explaining the next step in each solution.',
      summary: 'Common mistakes and ways to remember the next step in a coding interview.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:why-you-blank',
      title: 'Why You Blank on Coding Problems',
      hint: 'action',
      keywords: ['blank', 'panic', 'editorial', 'cognitive', '3sum', 'lru cache', 'guide'],
    },
  ],
});
