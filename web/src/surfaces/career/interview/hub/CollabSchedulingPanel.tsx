import { Suspense, lazy } from 'react';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import './collab-workspace-panels.css';

const LazyCalendlyRoute = lazy(() =>
  import('@/surfaces/career/calendly/CalendlyRoute').then((m) => ({
    default: m.CalendlyRoute,
  })),
);

/**
 * Scheduling workspace (booking links, availability, calendars, bookings, insights)
 * embedded directly inside the unified Collaboration Hub dialog.
 */
export function CollabSchedulingPanel() {
  return (
    <div className="collab-scheduling">
      <FeaturePlanGate feature="scheduling">
        <Suspense
          fallback={
            <div className="py-10 text-center text-xs text-ink3" role="status">
              Loading scheduling…
            </div>
          }
        >
          <LazyCalendlyRoute embedded />
        </Suspense>
      </FeaturePlanGate>
    </div>
  );
}
