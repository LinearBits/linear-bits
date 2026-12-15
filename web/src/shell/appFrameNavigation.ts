import { useState, useSyncExternalStore } from 'react';
import type { AppRoute, HubPage } from '@/store/workspace';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';
import { useAccountSession } from '@/platform/session/useAccountSession';

/**
 * What the app and route error boundaries reset on. The Library, every problem
 * and the Practice hub are all `route === 'workspace'`, so a crash there keyed
 * on the route alone stayed on screen while the learner picked another problem
 * from the sidebar, the tabs or ⌘K. Inside the workspace the screen and the open
 * item are part of "where the learner is".
 */
export function routeBoundaryResetKey(
  route: AppRoute,
  hubPage: HubPage,
  problemFocused: boolean,
  activeItemId: string,
): string {
  if (route !== 'workspace') return route;
  return `${route}:${hubPage}:${problemFocused ? activeItemId : ''}`;
}

/**
 * Routes whose screen stays mounted when the signed-in account leaves. The
 * one-time-token pages strip their token from the URL on mount and hold it
 * across the identity change they exist to perform (a password reset can end
 * the session it ran in), so a remount would lose the token and the result.
 * The sealed apps key their own subtree on the account (see JobsLayout).
 */
const ACCOUNT_BOUNDARY_FREE_ROUTES: ReadonlySet<AppRoute> = new Set<AppRoute>([
  'reset-password',
  'activate',
  'redeem',
  'jobs',
  'erp',
]);

const readOnLandingAlias = () =>
  typeof location !== 'undefined' && location.pathname.replace(/\/+$/, '') === '/home';
const notOnLandingAlias = () => false;

/**
 * '/' and '/home' are one route: the signed-in hub and Learn's landing. The
 * logo moves between them without changing the route, so read the path live.
 */
export function useOnLandingAlias(route: AppRoute): boolean {
  return useSyncExternalStore(
    subscribeSharedAppLocation,
    route === 'home' ? readOnLandingAlias : notOnLandingAlias,
    notOnLandingAlias,
  );
}

export function useAccountBoundaryKey(route: AppRoute) {
  const { departureCount } = useAccountSession();
  // Held as state so an exempt route keeps its key through a departure, and
  // moving between exempt and keyed routes does not remount on its own.
  const [accountBoundaryKey, setAccountBoundaryKey] = useState(departureCount);
  if (accountBoundaryKey !== departureCount && !ACCOUNT_BOUNDARY_FREE_ROUTES.has(route)) {
    setAccountBoundaryKey(departureCount);
  }
  return accountBoundaryKey;
}
