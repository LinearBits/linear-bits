import { useEffect } from 'react';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import { calendlyTargetFromLocation, jobsSchedulerUrl } from '@/lib/navigation/calendlyRoute';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { ROUTE_FLAG_GATES } from '@/lib/navigation/routeDefs';
import { useWorkspaceNavigation } from '@/store/workspace';
import { CalendlyPage } from './CalendlyPage';

/**
 * `/calendly`: the scheduler is part of Jobs mode, so viewers Jobs is open to
 * are handed to `/jobs/pipeline/scheduler` with the same tab or booking.
 * Everyone else keeps the standalone page, and so does the Collaboration dialog
 * (`embedded`): handing off from there would leave its Scheduling tab blank.
 */
export function CalendlyRoute({ embedded = false }: { embedded?: boolean } = {}) {
  const gate = useFeatureGate();
  // Wait for the session: Jobs access is decided by the signed-in profile, and
  // mounting the page first would fire its requests only to redirect.
  const deciding = useAuthOptional()?.loading ?? false;
  const jobsOpen = useJobsAccess() && gate(ROUTE_FLAG_GATES.jobs.keys);
  const { navigateToAppUrl } = useWorkspaceNavigation();
  const handOff = !embedded && !deciding && jobsOpen;

  useEffect(() => {
    if (!handOff) return;
    const target = calendlyTargetFromLocation(window.location);
    navigateToAppUrl(jobsSchedulerUrl(target, window.location.search), { replace: true });
  }, [handOff, navigateToAppUrl]);

  if (deciding || handOff) return null;
  return <CalendlyPage embedded={embedded} />;
}
