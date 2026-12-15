import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'why-you-forget',
  path: '/why-you-forget',
  label: 'Why you forget',
  title: 'Why you forget solved problems',
  load: () => import('./GuidePage').then((m) => ({ default: m.WhyYouForgetPage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'why-you-forget',
      title: pageTitle('Why you forget solved problems'),
      description:
        'You solved it last week and cannot write it today. Recognition is cheap. Interviews ask for recall — walk a room, hide the notes, come back on a schedule.',
      summary:
        'Why finished problem lists still fail mocks: they train recognition. LinearBits schedules retrieval with a memory room and a notes-away rebuild.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
});
