import { Suspense, lazy } from 'react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { AdminGate } from './shell/AdminGate';

const LazyAdminConsoleBody = lazy(() =>
  import('./modules/AdminConsoleShell').then((m) => ({ default: m.AdminConsoleBody })),
);

/**
 * The `/admin` route: mounted inside the app router (`AppRouter`, mounted by
 * `routes.tsx`) with zero nested routers or URL-follower hooks.
 *
 * `AdminGate` sits ahead of the lazy `AdminConsoleShell` import so signed-out
 * visitors and impersonating operators never download the module registry or
 * workbench shell chunk until verified admin access is granted.
 */
export function AdminConsole() {
  useDocumentTitle('Admin Console');
  return (
    <div className="h-full min-h-0 w-full">
      <AdminGate>
        <Suspense fallback={null}>
          <LazyAdminConsoleBody />
        </Suspense>
      </AdminGate>
    </div>
  );
}
