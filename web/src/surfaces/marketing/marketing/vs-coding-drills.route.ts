import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'vs-coding-drills',
  path: '/vs-coding-drills',
  label: 'Problem Drills vs. Memory Rooms',
  title: 'Problem Drills vs. Memory Rooms',
  load: () =>
    import('./CompareCodingDrillsPage').then((m) => ({ default: m.CompareCodingDrillsPage })),
  analytics: 'guide',
  chrome: { sidebar: false, tabs: false, marketing: true },
  nav: { navigators: { enterCodingDrills: '' } },
  seo: {
    index: {
      key: 'vs-coding-drills',
      title: pageTitle('Problem drills vs memory rooms'),
      description:
        'Compare coding drills with visual practice in Memory Rooms. Try a Two Sum example and explain the solution without looking at your notes.',
      summary: 'When to use coding drills and when to revisit a solution with visual clues.',
      changefreq: 'monthly',
      priority: 0.8,
      section: 'product',
    },
  },
  commands: [
    {
      id: 'nav:vs-coding-drills',
      title: 'Problem Drills vs. Memory Rooms',
      hint: 'action',
      keywords: ['vs', 'coding drills', 'compare', 'recall', 'spaced repetition'],
    },
  ],
});
