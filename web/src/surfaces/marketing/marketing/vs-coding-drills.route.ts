import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'vs-coding-drills',
  path: '/vs-coding-drills',
  label: 'Problem Drills',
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
        'Compare coding problem drills with tactile memory rooms, visual cues, notes-away rebuilds, and scheduled review.',
      summary: 'A comparison of problem drills and memory room practice.',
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
