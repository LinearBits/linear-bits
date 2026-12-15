import { lazy, useSyncExternalStore } from 'react';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { jobsPublicSubpath } from '@/lib/navigation/appRoute';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useAuthOptional } from '@/platform/session/authContext';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { RouteFallback } from '@/shell/RouteFallback';
import { routedApp } from '../routedApp';

/**
 * Jobs, sealed like the console: none of `@jobs/**` — the hub, the résumé
 * studio, pdf-lib and the state work-search forms — reaches a learner's bundle
 * except through this one lazy edge.
 */
const JobsApp = routedApp(() => import('@jobs/JobsApp').then((m) => ({ default: m.JobsApp })));
/** The Job Companion's public privacy and support pages: a light chunk with no Jobs API calls. */
const JobsPublicPage = lazy(() =>
  import('@jobs/shell/legal/JobsPublicPage').then((m) => ({ default: m.JobsPublicPage })),
);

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
  return <JobsApp />;
}
