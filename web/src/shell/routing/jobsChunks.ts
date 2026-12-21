import { memoizedImport } from '@/shell/memoizedImport';

export const loadJobsApp = memoizedImport(() =>
  import('@jobs/JobsApp').then((m) => ({ default: m.JobsApp })),
);

/** The `/jobs/overview` showcase on its own: it uses none of the suite behind it. */
export const loadJobsOverview = memoizedImport(() =>
  import('@jobs/shell/onboarding/JobsOverviewPage').then((m) => ({ default: m.JobsOverviewPage })),
);

export function isJobsOverviewPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').endsWith('/jobs/overview');
}

/** Cold load: fetch the page's code beside the session and site config it waits for. */
export function prefetchJobsRoute(): Promise<unknown> {
  const page = isJobsOverviewPath(window.location.pathname) ? loadJobsOverview : loadJobsApp;
  return Promise.all([import('./AppRouter'), page()]);
}
