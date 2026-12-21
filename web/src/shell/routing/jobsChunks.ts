import { memoizedImport } from '@/shell/memoizedImport';

const loadJobsSuite = memoizedImport(() => import('@jobs/JobsApp'));

export const loadJobsApp = memoizedImport(() =>
  loadJobsSuite().then((m) => ({ default: m.JobsApp })),
);

/** The `/jobs/overview` showcase on its own: it uses none of the suite behind it. */
export const loadJobsOverview = memoizedImport(() =>
  import('@jobs/shell/onboarding/JobsOverviewPage').then((m) => ({ default: m.JobsOverviewPage })),
);

export function isJobsOverviewPath(pathname: string): boolean {
  return pathname.replace(/\/+$/, '').endsWith('/jobs/overview');
}

/**
 * Everything `pathname` needs to paint: the suite's shell and the page inside
 * it, requested together rather than the page after the shell has rendered.
 */
export function prefetchJobsRoute(pathname = window.location.pathname): Promise<unknown> {
  const page = isJobsOverviewPath(pathname)
    ? loadJobsOverview()
    : Promise.all([loadJobsApp(), loadJobsSuite().then((m) => m.preloadJobsRoute(pathname))]).then(
        ([app]) => app,
      );
  return Promise.all([import('./AppRouter'), page]);
}
