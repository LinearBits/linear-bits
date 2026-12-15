import { type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isPlatformOwner } from '@linearbits/shared/permissions';
import { adminSubpath, canOpenAdminModule, getAdminRouteModule } from './adminRegistry';
import { useAuth } from './adminAuth';

/**
 * Redirects to the module launcher when the user lacks permission for the
 * current route. The launcher already hides what an operator cannot open, so
 * the only way here is a bookmark, a shared link, or access revoked mid-session
 * — the cases where silence reads as a broken link. `adminNotice` carries the
 * reason across the redirect; {@link AdminShell} toasts it once and clears it.
 */
export function AdminRouteGuard({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const location = useLocation();
  const path = adminSubpath(location.pathname);
  // Nested pages (the memory-room grid) answer to the module that owns them.
  const mod = getAdminRouteModule(path);

  if (path === 'overview' && !isPlatformOwner(profile)) {
    return (
      <Navigate
        to="/admin"
        replace
        state={{ adminNotice: 'Operations overview is only available to the platform owner.' }}
      />
    );
  }

  if (mod && !canOpenAdminModule(profile, mod)) {
    return (
      <Navigate
        to="/admin"
        replace
        state={{
          adminNotice: mod.ownerOnly
            ? `${mod.title} is only available to the platform owner.`
            : `${mod.title} is not part of your console access.`,
        }}
      />
    );
  }

  return <>{children}</>;
}
