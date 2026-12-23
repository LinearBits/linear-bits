import { useEffect } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useWorkspaceNavigation, type AppRoute } from '@/store/workspace';
import { parseCmsPageSlugFromPathname, readCurrentPage } from '@/lib/navigation/appRoute';
import { installPublicPageScroll } from '@/lib/navigation/publicPageScroll';
import { MARKETING_ROUTES } from '@/shell/sidebarViewer';

interface RouteFocusState {
  lastFocusRoute: AppRoute | null;
}

const ROUTE_FOCUS_TOKEN = createRuntimeToken<RouteFocusState>('shell/routeFocusManager');

function routeFocusState(runtime: AppRuntime): RouteFocusState {
  return runtime.get(ROUTE_FOCUS_TOKEN, () => ({ lastFocusRoute: null }));
}

/** Test-only: reset cross-mount focus tracking between cases. */
export function resetRouteFocusTracking(runtime: AppRuntime = currentAppRuntime()) {
  routeFocusState(runtime).lastFocusRoute = null;
}

/** Move keyboard/screen-reader focus to the main region after SPA navigation (not on first load). */
export function RouteFocusManager() {
  const runtime = useAppRuntime();
  const { route } = useWorkspaceNavigation();
  useEffect(() => {
    const main = document.getElementById('main-content');
    if (!main) return;
    return installPublicPageScroll(main, () => {
      const currentPage = readCurrentPage();
      return (
        (currentPage !== null && MARKETING_ROUTES.has(currentPage)) ||
        Boolean(parseCmsPageSlugFromPathname(location.pathname))
      );
    });
  }, []);
  useEffect(() => {
    const state = routeFocusState(runtime);
    if (state.lastFocusRoute === null) {
      state.lastFocusRoute = route;
      return;
    }
    if (state.lastFocusRoute === route) return;
    state.lastFocusRoute = route;
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [route, runtime]);
  return null;
}
