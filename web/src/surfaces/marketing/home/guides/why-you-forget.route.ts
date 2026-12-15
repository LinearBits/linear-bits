import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'why-you-forget',
  path: '/why-you-forget',
  label: 'Why you forget',
  title: 'Why you forget problems you already solved',
  load: () => import('./GuidePage').then((m) => ({ default: m.WhyYouForgetPage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'why-you-forget',
      title: pageTitle('Why you forget solved problems'),
      description:
        'Use Two Sum to find the first step you forgot. Try a repeated number, check your reasoning and solve the problem again with a new input.',
      summary: 'A practical way to move from recognizing a solution to writing it from memory.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
