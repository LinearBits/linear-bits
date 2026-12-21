import { defineRoute } from '@linearbits/sdk';

/**
 * Linear Jobs (Jobs suite) owns its router under `/jobs`; the audience check lives in
 * JobsRoute. Resume Studio became the Jobs résumé studio and the résumé parser moved here from
 * the ERP; their old paths keep their tails.
 */
export default defineRoute({
  id: 'jobs',
  path: '/jobs',
  label: 'Jobs',
  load: () => import('./JobsRoute').then((m) => ({ default: m.JobsRoute })),
  eager: true,
  nested: true,
  redirects: [
    { from: '/resume', to: '/resumes', subtree: true },
    { from: '/erp/resume-parser', to: '/resume-parser', subtree: true },
  ],
  flags: { keys: ['jobs'], feature: 'Jobs' },
  core: 'jobs',
  analytics: 'jobs',
  chrome: { sidebar: 'rail', tabs: false },
  prefetch: { boot: 'jobs' },
  nav: {
    items: ['jobs', 'resume'],
    navigators: {
      enterJobs: '',
      enterResume: '/resumes',
      enterJobSearch: '/search',
      enterJobsPipeline: '/pipeline',
      enterApplyKit: '/apply',
    },
  },
  seo: {
    disallow: [
      { reason: 'Jobs — admin preview; per-account pipeline and résumés' },
      { path: '/resume', reason: 'Resume Studio — interactive session workspace' },
    ],
  },
});
