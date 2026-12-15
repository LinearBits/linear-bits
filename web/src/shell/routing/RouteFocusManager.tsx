import { useEffect } from 'react';
import { useWorkspaceNavigation, type AppRoute } from '@/store/workspace';
import { parseCmsPageSlugFromPathname, readCurrentPage } from '@/lib/navigation/appRoute';
import { installPublicPageScroll } from '@/lib/navigation/publicPageScroll';
import { MARKETING_ROUTES } from '@/shell/sidebarViewer';

// Module-level, not a ref: a remount of the tree around the manager (a route
// crossing the catalog boundary swaps its shape) would otherwise re-seed the
// last route and swallow the exact transition the focus move exists for.
let lastFocusRoute: AppRoute | null = null;

/** Test-only: reset cross-mount focus tracking between cases. */
export function resetRouteFocusTracking() {
  lastFocusRoute = null;
}

/** Move keyboard/screen-reader focus to the main region after SPA navigation (not on first load). */
export function RouteFocusManager() {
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
    if (lastFocusRoute === null) {
      lastFocusRoute = route;
      return;
    }
    if (lastFocusRoute === route) return;
    lastFocusRoute = route;
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [route]);
  return null;
}
