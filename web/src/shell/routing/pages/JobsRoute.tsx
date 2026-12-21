import { lazy, useEffect, useSyncExternalStore } from 'react';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { jobsPublicSubpath } from '@/lib/navigation/appRoute';
import { afterRoutePaint } from '@/lib/runtime/afterRoutePaint';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useAuthOptional } from '@/platform/session/authContext';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { RouteFallback } from '@/shell/RouteFallback';
import { isJobsOverviewPath, loadJobsApp, loadJobsOverview } from '../jobsChunks';
import { routedApp } from '../routedApp';

/**
 * Jobs, sealed like the console: none of `@jobs/**` — the hub, the résumé
 * studio, pdf-lib and the state work-search forms — reaches a learner's bundle
 * except through the lazy edges in `jobsChunks.ts`.
 */
const JobsApp = routedApp(loadJobsApp);
const JobsOverviewPage = routedApp(loadJobsOverview);
/** The Job Companion's public privacy and support pages: a light chunk with no Jobs API calls. */
const JobsPublicPage = lazy(() =>
  import('@jobs/shell/legal/JobsPublicPage').then((m) => ({ default: m.JobsPublicPage })),
);

/** Every link on the showcase opens the suite, so fetch it once the showcase has painted. */
function JobsOverview() {
  useEffect(() => afterRoutePaint(() => void loadJobsApp().catch(() => undefined)), []);
  return <JobsOverviewPage />;
}

/**
 * Jobs is an admin preview until `jobs_customers` opens it; anyone else gets the
 * same 404 an unknown path shows, once the session is known. The extension's
 * privacy and support pages stay public: the Chrome Web Store links to them.
 */
export function JobsRoute() {
  const pathname = useSyncExternalStore(subscribeAppLocation, () => window.location.pathname);
  const auth = useAuthOptional();
  const allowed = useJobsAccess();
  const publicSubpath = jobsPublicSubpath(pathname);
  if (publicSubpath) return <JobsPublicPage subpath={publicSubpath} />;
  if (auth?.loading) return <RouteFallback />;
  if (!allowed) return <NotFoundPanel />;
  if (isJobsOverviewPath(pathname)) return <JobsOverview />;
  return <JobsApp />;
}
