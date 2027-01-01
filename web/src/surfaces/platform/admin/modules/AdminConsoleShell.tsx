import { Suspense, lazy } from 'react';
import { Loader2Icon } from 'lucide-react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminGate } from '../shell/AdminGate';
import { AdminRouteGuard } from '../shell/AdminRouteGuard';
import { AdminShell } from '../shell/AdminShell';
import { ToastProvider } from '../shell/ToastProvider';
import { adminModules, type AdminModule } from '../shell/adminRegistry';
import { AdminModuleInfoContext } from '../shell/moduleInfoContext';
import type { AdminInfo } from '../shell/InfoPopover';
import { ModuleLauncher } from './launcher/ModuleLauncher';
import '../styles/admin.css';
import '../shell/console/admin-console.css';

// Lazy like every registry module: the overview pulls in the metrics and
// client-error clients, and `AdminRouteGuard` turns support and editor away
// from `/overview` outright — they were downloading a route they cannot open.
const DashboardWorkbench = lazy(() =>
  import('./dashboard/DashboardWorkbench').then((m) => ({
    default: m.DashboardWorkbench,
  })),
);
const CategoryMemoryRoomsGridPage = lazy(() =>
  import('./content/memory/CategoryMemoryRoomsGridPage').then((m) => ({
    default: m.CategoryMemoryRoomsGridPage,
  })),
);

/** The registry's own description of a module, as its header's "about" card. */
function moduleInfo(mod: AdminModule): AdminInfo {
  const access = mod.ownerOnly
    ? 'Platform owner only.'
    : mod.viaModule
      ? mod.viaLevel === 'manage'
        ? `Opens with the ${mod.viaModule} manage grant, which every read and write here needs.`
        : `Opens with the ${mod.viaModule} grant; writes need its manage level.`
      : "View reads; every change needs the module's manage grant and is audited.";
  return {
    summary: mod.description,
    points: mod.capabilities,
    note: `${mod.group} · ${access}`,
  };
}

const MODULE_INFO_BY_ID: ReadonlyMap<string, AdminInfo> = new Map(
  adminModules.map((mod) => [mod.id, moduleInfo(mod)]),
);

function ModuleFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex h-full flex-col gap-3 p-4 text-sm text-ink3"
    >
      <div className="flex items-center justify-between border-b border-edge pb-3">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 animate-pulse rounded-lg bg-panel2" aria-hidden="true" />
          <div className="space-y-1.5">
            <div className="h-4 w-36 animate-pulse rounded bg-panel2" aria-hidden="true" />
            <div className="h-3 w-56 animate-pulse rounded bg-panel2" aria-hidden="true" />
          </div>
        </div>
        <span className="inline-flex items-center gap-2 text-xs text-ink3">
          <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
          Loading module…
        </span>
      </div>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
        <div className="h-24 animate-pulse rounded-xl border border-edge bg-panel" />
        <div className="h-24 animate-pulse rounded-xl border border-edge bg-panel" />
        <div className="h-24 animate-pulse rounded-xl border border-edge bg-panel" />
      </div>
      <div
        className="min-h-48 flex-1 animate-pulse rounded-xl border border-edge bg-panel"
        aria-hidden="true"
      />
    </div>
  );
}

/**
 * Console routing, mounted under `/admin` on the app router.
 */
function AdminRoutes() {
  return (
    <Routes>
      <Route path="/admin" element={<AdminShell />}>
        <Route index element={<ModuleLauncher />} />
        <Route path="dashboard" element={<Navigate to="/admin/overview" replace />} />
        <Route
          path="overview"
          element={
            <AdminRouteGuard>
              <Suspense fallback={<ModuleFallback />}>
                <DashboardWorkbench />
              </Suspense>
            </AdminRouteGuard>
          }
        />
        <Route
          path="memory-rooms/grid"
          element={
            <AdminRouteGuard>
              <Suspense fallback={<ModuleFallback />}>
                <CategoryMemoryRoomsGridPage />
              </Suspense>
            </AdminRouteGuard>
          }
        />
        <Route
          path="memory-rooms/grid/:categoryId"
          element={
            <AdminRouteGuard>
              <Suspense fallback={<ModuleFallback />}>
                <CategoryMemoryRoomsGridPage />
              </Suspense>
            </AdminRouteGuard>
          }
        />
        {adminModules.map((mod) => {
          const Module = mod.component;
          const info = MODULE_INFO_BY_ID.get(mod.id) ?? null;
          return (
            <Route
              key={mod.id}
              path={mod.path}
              element={
                <AdminRouteGuard>
                  <AdminModuleInfoContext.Provider value={info}>
                    <Suspense fallback={<ModuleFallback />}>
                      <Module />
                    </Suspense>
                  </AdminModuleInfoContext.Provider>
                </AdminRouteGuard>
              }
            />
          );
        })}
        <Route
          path="*"
          element={
            <Navigate
              to="/admin"
              replace
              state={{ adminNotice: 'That admin page does not exist.' }}
            />
          }
        />
      </Route>
    </Routes>
  );
}

/**
 * Everything inside the router. Split out so tests can mount the console under
 * a `MemoryRouter` and so `AdminConsole` lazy-loads it without exposing every
 * admin chunk in the boot router's preload table.
 */
export function AdminConsoleBody() {
  return (
    <ToastProvider>
      <AdminGate>
        <AdminRoutes />
      </AdminGate>
    </ToastProvider>
  );
}
