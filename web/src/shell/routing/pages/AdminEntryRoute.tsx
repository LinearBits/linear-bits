import { lazy, useEffect, useSyncExternalStore } from 'react';
import { canOpenAdminConsole } from '@/lib/adminAccess';
import { pagePath } from '@/lib/navigation/appRoute';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useAuthOptional } from '@/platform/session/authContext';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { RouteFallback } from '@/shell/RouteFallback';
import { routedApp } from '../routedApp';

/**
 * The back-office console. Its own chunk by design: none of `@admin/**` — the
 * editor stack, the flow canvas, every workbench — may reach a learner's bundle,
 * and only this one lazy edge connects the two trees.
 */
const AdminConsoleRoute = routedApp(() =>
  import('@admin/AdminConsole').then((m) => ({ default: m.AdminConsole })),
);
const AdminArticlesRoute = lazy(() =>
  import('@admin/modules/content/articles/AdminArticlesPage').then((m) => ({
    default: m.AdminArticlesPage,
  })),
);

function LegacyYouTubeRouteRedirect() {
  useEffect(() => {
    const old = new URLSearchParams(window.location.search);
    const oldTab = old.get('tab');
    const sharedResources =
      oldTab === 'resources' || (oldTab === 'tools' && old.get('tool') === 'resources');
    const destination = `${pagePath('admin')}/articles${sharedResources ? '?tab=resources' : old.get('article') ? `?article=${encodeURIComponent(old.get('article')!)}` : ''}`;
    window.location.replace(destination);
  }, []);
  return null;
}

/** The standalone articles screen and the console each own the viewport. */
export function AdminEntryRoute() {
  const auth = useAuthOptional();
  const pathname = useSyncExternalStore(subscribeAppLocation, () => window.location.pathname);
  if (auth?.loading) return <RouteFallback />;
  if (!auth) return <NotFoundPanel />;

  const isVerifiedAdmin =
    !auth.isAnonymous &&
    !auth.authUnavailable &&
    !auth.impersonating &&
    canOpenAdminConsole(auth.profile ?? null);

  // Never fetch any `@admin/*` chunk for a signed-in non-admin learner.
  // Signed-out visitors and impersonating operators still reach `<AdminGate>`
  // inside `AdminConsole` (which stays separated from the workbench bundle)
  // so they can sign in or exit impersonation.
  if (auth.profile && !auth.isAnonymous && !auth.impersonating && !isVerifiedAdmin) {
    return <NotFoundPanel />;
  }

  const canonical = pathname.replace(/\/+$/, '');
  if (isVerifiedAdmin && canonical === `${pagePath('admin')}/youtube`) {
    return <LegacyYouTubeRouteRedirect />;
  }
  if (isVerifiedAdmin && canonical === `${pagePath('admin')}/articles`) {
    return <AdminArticlesRoute />;
  }
  return <AdminConsoleRoute />;
}
