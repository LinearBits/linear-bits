import { defineRoute } from '@linearbits/sdk';
import { pageTitle } from '@/lib/seo/site';

/**
 * The interview records list; `/interview` (singular) is the live board.
 */
export default defineRoute({
  id: 'interviews',
  path: '/interviews',
  label: 'Collaboration',
  load: () => import('./MyInterviewsPage').then((m) => ({ default: m.MyInterviewsPage })),
  flags: { keys: ['interview'], feature: 'Interviews' },
  plan: 'canvas',
  sync: true,
  core: 'interview',
  analytics: 'interview_hub',
  nav: { items: ['interviews'] },
  seo: {
    disallow: 'authenticated interview records',
    noindexTitle: pageTitle('Collaboration'),
  },
});
