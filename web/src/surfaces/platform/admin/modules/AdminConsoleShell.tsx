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

const moduleInfoCache = new Map<string, AdminInfo>();

/** The registry's own description of a module, as its header's "about" card. */
function moduleInfo(mod: AdminModule): AdminInfo {
  const cached = moduleInfoCache.get(mod.id);
  if (cached) return cached;
  const access = mod.ownerOnly
    ? 'Platform owner only.'
    : mod.viaModule
      ? mod.viaLevel === 'manage'
        ? `Opens with the ${mod.viaModule} manage grant, which every read and write here needs.`
        : `Opens with the ${mod.viaModule} grant; writes need its manage level.`
      : "View reads; every change needs the module's manage grant and is audited.";
  const info: AdminInfo = {
    summary: mod.description,
    points: mod.capabilities,
    note: `${mod.group} · ${access}`,
  };
  moduleInfoCache.set(mod.id, info);
  return info;
}

function ModuleFallback() {
  return (
    <div className="flex h-full items-center justify-center gap-2 text-sm text-ink3">
      <Loader2Icon className="h-4 w-4 animate-spin" />
      Loading module…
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
          return (
            <Route
              key={mod.id}
              path={mod.path}
              element={
                <AdminRouteGuard>
                  <AdminModuleInfoContext.Provider value={moduleInfo(mod)}>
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
