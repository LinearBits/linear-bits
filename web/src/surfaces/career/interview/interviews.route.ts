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
  nested: true,
  redirects: [{ from: '/calendly', to: '/scheduling', subtree: true }],
  flags: { keys: ['interview'], feature: 'Interviews' },
  plan: 'canvas',
  sync: true,
  core: 'interview',
  analytics: 'interview_hub',
  nav: { items: ['interviews', 'calendly'] },
  seo: {
    disallow: [
      { reason: 'authenticated interview records' },
      { path: '/calendly', reason: 'merged into /interviews/scheduling' },
    ],
    noindexTitle: pageTitle('Collaboration'),
  },
});
