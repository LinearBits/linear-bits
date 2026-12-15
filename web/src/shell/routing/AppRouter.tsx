import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import { notifyRouterLocationChanged, registerRouterNavigate } from '@/lib/navigation/appRoute';

/**
 * Hands the router's `navigate` to `appRoute.ts` while it is mounted, so
 * programmatic URL writes and React Router `<Link>` / `useNavigate()` calls
 * drive the same history; router commits flow back to the shell's URL store.
 */
function RouterSync() {
  const navigate = useNavigate();
  const location = useLocation();
  // Re-registering on pathname changes would mark the new URL as synced before the shell sees it.
  const navigateRef = useRef(navigate);
  useLayoutEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);
  useLayoutEffect(
    () =>
      registerRouterNavigate((url, opts) => {
        void navigateRef.current(url, opts);
      }),
    [],
  );
  useEffect(() => {
    notifyRouterLocationChanged();
  }, [location.pathname, location.search, location.hash]);
  return null;
}

/**
 * The one `<BrowserRouter>` for the React Router apps (ERP, Jobs, the admin
 * console and the platform home). `routes.tsx` mounts it around the active
 * app's root, and the shell renders a single route at a time, so there is
 * never more than one router; Learn routes run without it and keep
 * `react-router` off their boot graph.
 */
export function AppRouter({ children }: { children: ReactNode }) {
  return (
    <BrowserRouter>
      <RouterSync />
      {children}
    </BrowserRouter>
  );
}
