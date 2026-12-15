import { lazy } from 'react';
import { NotFoundPanel } from '@/shell/NotFoundPanel';

/** Keep the Experiments Lab chunk out of production builds entirely. */
const ExperimentsPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/surfaces/labs/experiments/ExperimentsPage').then((m) => ({
        default: m.ExperimentsPage,
      })),
    )
  : null;

/** The registry blocks this route outside development before its chunk can mount. */
export function ExperimentsRoute() {
  if (!ExperimentsPage) return <NotFoundPanel />;
  return <ExperimentsPage />;
}
