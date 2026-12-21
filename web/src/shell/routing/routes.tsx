import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { useWorkspaceNavigation, type AppRoute } from '@/store/workspace';
import { isFeatureEnabled } from '@/lib/siteConfig';
import { FEATURE_FLAGS, featureFlagDecision } from '@/lib/featureFlags';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { ROUTE_FLAG_GATES, type AppPage, type RouteFlagGate } from '@/lib/navigation/routeDefs';
import type { RouteEntry } from './routeEntry';
import { RouteContentReady, WalledTitle } from './RouteContentReady';
import { LazyBoundary } from '@/shell/LazyBoundary';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { useAuthOptional } from '@/platform/session/authContext';
import { canOpenAdminConsole, canOpenYouTubeStudio } from '@/lib/adminAccess';
import { FeatureDisabled } from './FeatureDisabled';
import { GENERATED_ROUTES } from './routeTable.generated';
import './registerMemoryLanguageHosts';

const PageView = preloadableLazy(() =>
  import('@/surfaces/marketing/pages/PageView').then((m) => m.PageView),
);
/**
 * Plan wall for routes whose feature the admin can move between plans. Lazy so
 * the gate (and the paywall it draws) never rides the boot graph; it loads with
 * the first plan-gated route.
 */
const FeaturePlanGate = preloadableLazy(() =>
  import('@/surfaces/learning/learn/premium/FeaturePlanGate').then((m) => m.FeaturePlanGate),
);
export const PlatformPaletteSync = lazy(() =>
  import('@erp/shell/ErpShellEntry').then((m) => ({ default: m.PlatformPaletteEntry })),
);

export { ErpSidebarHost } from '@/shell/sidebarDrawer';
export type { RouteEntry } from './routeEntry';

import { RouteFallback, routeFallbackVariantFromLocation } from '@/shell/RouteFallback';
export { RouteFallback, routeFallbackVariantFromLocation };

function LazyRoute({ children }: { children: ReactNode }) {
  return <LazyBoundary fallback={<RouteFallback />}>{children}</LazyBoundary>;
}

function NotFoundRoute() {
  return <NotFoundPanel />;
}

const FLAG_GATES: Partial<Record<AppPage, RouteFlagGate>> = ROUTE_FLAG_GATES;

/**
 * Every page's entry, from its `*.route.ts` declaration (see
 * `routeTable.generated.tsx`), plus the built-in not-found page.
 */
export const ROUTES: Record<AppRoute, RouteEntry> = {
  ...(Object.fromEntries(
    Object.entries(GENERATED_ROUTES).map(([page, entry]) => {
      const gate = FLAG_GATES[page as AppPage];
      return [page, gate ? { ...entry, requiredFlags: gate } : entry];
    }),
  ) as Record<AppPage, RouteEntry>),
  'not-found': { Component: NotFoundRoute, label: 'Page not found' },
};

/** Fetch what `route` renders first: its screen, and the plan wall in front of it. */
export function preloadRoute(route: AppRoute): Promise<unknown> {
  const { Component, planFeature } = ROUTES[route];
  return Promise.all([
    'preload' in Component ? (Component.preload as () => Promise<unknown>)() : undefined,
    planFeature ? FeaturePlanGate.preload() : undefined,
  ]);
}

export function routeNeedsCatalog(route: AppRoute): boolean {
  const entry = ROUTES[route];
  return entry.catalog ?? entry.sync === true;
}

export type RouteFeatureAvailability = 'available' | 'resolving' | 'disabled';

/**
 * Shared by rendering, data hydration, and speculative chunk loading.
 *
 * `configTrusted` is a required parameter rather than an optional one on
 * purpose: `featureFlagDecision` defaults it to `true`, so an omission here is
 * silent, and this table was the one consumer that omitted it — the nav hid
 * Store and Pricing on an untrusted config while a deep link still mounted the
 * full page with live checkout entry points.
 */
export function routeFeatureAvailability(
  entry: RouteEntry,
  config: SiteConfig,
  settled: boolean,
  configTrusted: boolean,
): RouteFeatureAvailability {
  const gate = entry.requiredFlags;
  if (!gate) return 'available';
  if (!settled) return 'resolving';
  return gate.keys.every((key) => isFeatureEnabled(config, key, { configTrusted }))
    ? 'available'
    : 'disabled';
}

export function RouteGuard({ entry }: { entry: RouteEntry }) {
  if (entry.adminTierOnly) return <AdminTierRoute entry={entry} />;
  return <FlaggedRoute entry={entry} />;
}

function FlaggedRoute({ entry }: { entry: RouteEntry }) {
  const { config, settled, configTrusted, refresh } = useSiteConfig();
  const gate = entry.requiredFlags;
  const availability = routeFeatureAvailability(entry, config, settled, configTrusted);
  if (availability === 'resolving') return <RouteFallback />;
  if (gate && availability === 'disabled') {
    if (entry.disabledRedirect) {
      return <DisabledRouteRedirect target={entry.disabledRedirect} />;
    }
    const decisions = gate.keys.map((key) => ({
      key,
      decision: featureFlagDecision(config, key, { configTrusted }),
    }));
    // A surface the visitor was never promised is not "temporarily
    // unavailable" — saying so advertises an internal lab to anyone who guesses
    // the URL. Two cases 404 like any unknown path:
    //   · the BUILD does not contain it (`unavailable`), and
    //   · it is a `development` lifecycle sandbox that is simply switched off —
    //     internal tooling has no public promise to apologise for.
    // Everything else is a real product surface an operator paused, or a
    // fail-closed surface whose site config could not be loaded.
    const hidden = decisions.some(
      ({ key, decision }) =>
        decision.state === 'unavailable' ||
        (!decision.enabled && FEATURE_FLAGS[key].lifecycle === 'development'),
    );
    if (hidden) return <NotFoundPanel />;
    const configUnavailable = decisions.some(({ decision }) => decision.source === 'failsafe');
    return (
      <FeatureDisabled
        feature={gate.feature}
        reason={configUnavailable ? 'config-unavailable' : 'paused'}
        {...(configUnavailable ? { onRetry: refresh } : {})}
      />
    );
  }
  if (entry.adminOnly) return <AdminOnlyRoute entry={entry} />;
  return <RouteBody entry={entry} />;
}

function AdminTierRoute({ entry }: { entry: RouteEntry }) {
  const auth = useAuthOptional();
  if (auth?.loading) return <RouteFallback />;
  if (
    !auth ||
    auth.authUnavailable ||
    auth.isAnonymous ||
    auth.impersonating ||
    !canOpenYouTubeStudio(auth.profile)
  ) {
    return <NotFoundPanel />;
  }
  return <FlaggedRoute entry={entry} />;
}

function RouteBody({ entry }: { entry: RouteEntry }) {
  const { Component, planFeature } = entry;
  return (
    <RouteContentReady surface={entry.label}>
      {planFeature ? (
        <FeaturePlanGate
          feature={planFeature}
          headerTitle={entry.label}
          wallHead={<WalledRouteHead entry={entry} />}
        >
          <Component />
        </FeaturePlanGate>
      ) : (
        <Component />
      )}
    </RouteContentReady>
  );
}

/**
 * The route's document head while its plan wall stands in for the page: the
 * page sets it itself, so without this the tab kept the previous page's title.
 */
const WalledSeoHead = lazy(() =>
  import('./WalledSeoHead').then((m) => ({ default: m.WalledSeoHead })),
);

function WalledRouteHead({ entry }: { entry: RouteEntry }) {
  return entry.seo ? (
    <Suspense fallback={null}>
      <WalledSeoHead seo={entry.seo} />
    </Suspense>
  ) : (
    <WalledTitle label={entry.label} />
  );
}

/**
 * Holds an operator-only route until the session is known, then 404s anyone
 * who could not open the admin console. Guests, anonymous profiles, and
 * admins outside the configured identity all land on the same page an
 * unknown path shows.
 */
function AdminOnlyRoute({ entry }: { entry: RouteEntry }) {
  const auth = useAuthOptional();
  if (auth?.loading) return <RouteFallback />;
  const allowed =
    Boolean(auth) &&
    !auth?.isAnonymous &&
    !auth?.authUnavailable &&
    !auth?.impersonating &&
    canOpenAdminConsole(auth?.profile ?? null);
  if (!allowed) return <NotFoundPanel />;
  return <RouteBody entry={entry} />;
}

function DisabledRouteRedirect({
  target,
}: {
  target: NonNullable<RouteEntry['disabledRedirect']>;
}) {
  const { enterBrowse } = useWorkspaceNavigation();
  useEffect(() => {
    if (target === 'library') enterBrowse(null, null, { replace: true });
  }, [enterBrowse, target]);
  return <RouteFallback variant="library" label="Opening the Library" />;
}

export function Shell({ cmsSlug }: { cmsSlug: string | null }) {
  const { route } = useWorkspaceNavigation();
  if (cmsSlug)
    return (
      <LazyRoute>
        <PageView slug={cmsSlug} />
      </LazyRoute>
    );
  const entry: RouteEntry | undefined = ROUTES[route];
  if (!entry) return <NotFoundRoute />;
  return (
    <LazyRoute>
      <RouteGuard entry={entry} />
    </LazyRoute>
  );
}
