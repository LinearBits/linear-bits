import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'streak-badge',
  path: '/streak-badge',
  label: 'Streak Badge',
  title: 'Self-reported streak badge',
  load: () => import('./StreakBadgePage').then((m) => ({ default: m.StreakBadgePage })),
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterStreakBadge: '' } },
  seo: {
    index: {
      key: 'streak-badge',
      title: pageTitle('Self-reported streak badge'),
      description:
        'Make a self-reported SVG badge from the rooms and recall streak you enter, then add it to your GitHub README. LinearBits does not verify the numbers.',
      summary: 'Downloadable, self-reported SVG streak badge for a GitHub profile README.',
      changefreq: 'monthly',
      priority: 0.7,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:streak-badge',
      title: 'Self-reported streak badge',
      hint: 'action',
      keywords: ['streak', 'badge', 'github', 'readme', 'svg', 'self-reported'],
    },
  ],
});
