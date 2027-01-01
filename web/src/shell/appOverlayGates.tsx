import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import {
  ROUTES,
  RouteFallback,
  routeFeatureAvailability,
  routeNeedsCatalog,
} from './routing/routes';
import { ErrorBoundary } from './ErrorBoundary';
import { LazyBoundary } from './LazyBoundary';
import { preloadableLazy } from './preloadableLazy';
import { useMountOnceLoaded } from './useMountOnceLoaded';
import { prefetchLearnBoot } from './routing/prefetchLearnChunks';
import { prefetchCatalogProvider, prefetchInterviewRoute } from './prefetchRouteChunks';
import { useShortcutsHelpOpen } from './workspace/shortcutsHelpStore';
import { lazyOf } from './preloadableLazy';
// Leaf modules only — the overlay itself is the lazy import below, so the
// walkthrough's chunk never lands in the landing bundle.
import {
  hasPageTour,
  hasSeenLearnTour,
  isTourRoute,
  tourSurfaceOf,
  useLearnTourReplayRequests,
  usePageTourRequests,
} from '@/surfaces/learning/learn/tour';
// Leaf: storage only. The dock itself is the lazy import below.
import { welcomeDockWanted } from '@/surfaces/account/onboarding/dock/welcomeDockState';
import { subscribeWelcomeDockRequest } from '@/surfaces/account/onboarding/freeRoom';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import { useDojoDialogOpen } from '@/store/dojo/dojoDialogStore';
import { useDojoDialogUrlSync } from '@/store/dojo/useDojoDialogUrlSync';
import {
  learnFirstRunTourPending,
  learnInterviewSetupActive,
} from '@/store/learn/firstVisitDialogs';

const CatalogSyncHost = lazyOf(prefetchCatalogProvider, (m) => m.CatalogProvider);
const WarmLinks = lazyOf(
  () => import('./routing/useWarmLinks'),
  (m) => m.WarmLinks,
);
const SettingsDialog = preloadableLazy(() =>
  import('@/surfaces/account/settings/SettingsDialog').then((m) => m.SettingsDialog),
);
const ShortcutsHelpHost = preloadableLazy(() =>
  import('./workspace/ShortcutsOverlay').then((m) => m.ShortcutsHelpHost),
);
const DojoDialogHost = preloadableLazy(() =>
  import('@/surfaces/learning/dojo/ui/DojoDialogHost').then((m) => m.DojoDialogHost),
);
const LearnTours = lazy(() =>
  import('@/surfaces/learning/learn/tour/LearnTours').then((m) => ({ default: m.LearnTours })),
);
const WelcomeDockHost = lazy(() =>
  import('@/surfaces/account/onboarding/dock/WelcomeDockHost').then((m) => ({
    default: m.WelcomeDockHost,
  })),
);
// Lazy like AppSidebar: WorkspaceFallbackNavigation only mounts if needed.
const ProblemSourceUnavailableDialog = lazy(() =>
  import('@/surfaces/learning/learn/studio/ProblemSourceUnavailableDialog').then((m) => ({
    default: m.ProblemSourceUnavailableDialog,
  })),
);

export function ProblemSourceUnavailableDialogGate() {
  const { problemSourceNotice } = useWorkspaceNavigation();
  if (!problemSourceNotice) return null;
  return (
    <ErrorBoundary label="problem-source-dialog" fallback={null}>
      <Suspense fallback={null}>
        <ProblemSourceUnavailableDialog />
      </Suspense>
    </ErrorBoundary>
  );
}

/*
 * The on-demand overlays below each sit in their own boundary: a lazy chunk that
 * fails to load (offline, flaky network) otherwise reached the `app` boundary
 * and replaced the whole page. The boundary still runs the stale-deploy reload.
 * No resetKey on purpose — React.lazy caches the rejection, so a reset would
 * only re-throw it and file a second crash report.
 */

export function WarmLinksGate() {
  return (
    <ErrorBoundary label="warm-links" fallback={null}>
      <Suspense fallback={null}>
        <WarmLinks />
      </Suspense>
    </ErrorBoundary>
  );
}

/** Mount SettingsDialog only after first open so canvas UI stays out of the landing chunk. */
export function SettingsDialogHost() {
  const { settingsOpen } = useWorkspaceChrome();
  const mounted = useMountOnceLoaded(settingsOpen, SettingsDialog.preload);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="settings-dialog" fallback={null}>
      <Suspense fallback={null}>
        <SettingsDialog />
      </Suspense>
    </ErrorBoundary>
  );
}

/** Same mounted-once gate for the shortcuts overlay: its chunk stays unfetched until first open. */
export function ShortcutsHelpGate() {
  const mounted = useMountOnceLoaded(useShortcutsHelpOpen(), ShortcutsHelpHost.preload);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="shortcuts-help" fallback={null}>
      <Suspense fallback={null}>
        <ShortcutsHelpHost />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Same gate for the dojo overlay — its chunk carries the xyflow stylesheet and
 * game registry, which used to download on every landing-page visit.
 */
export function DojoDialogGate() {
  useDojoDialogUrlSync();
  const mounted = useMountOnceLoaded(useDojoDialogOpen(), DojoDialogHost.preload);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="dojo-dialog" fallback={null}>
      <Suspense fallback={null}>
        <DojoDialogHost />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Same mounted-once gate as the overlays above. The tours' chunk is fetched only
 * once the learner is on a screen that has something to show: the walkthrough's
 * routes before it has been seen, a screen whose page tour this browser has not
 * had, or any request from Help. A browser that has seen everything it visits
 * fetches nothing.
 *
 * Deliberately never unmounts: the walkthrough crosses from My Learning to the
 * Memory House mid-run, and a gate that dropped on the route change would take
 * the overlay with it.
 */
export function LearnTourGate({ ready }: { ready: boolean }) {
  const { route, hubPage, problemFocused } = useWorkspaceNavigation();
  const surface = tourSurfaceOf({ route, hubPage, problemFocused });
  const replayRequests = useLearnTourReplayRequests();
  const pageTourRequests = usePageTourRequests();
  const interviewSetupActive = learnInterviewSetupActive.use();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (mounted || !ready) return;
    const walkthrough = isTourRoute(route) && (replayRequests > 0 || !hasSeenLearnTour());
    // Never race a blocking tour overlay against an already-open InterviewSetupDialog.
    if (interviewSetupActive || learnInterviewSetupActive.get()) return;
    // Per-page tours stay opt-in (Help / Tour button) unless explicitly requested so
    // workspace routes never auto-dim on first visit.
    const pageTour = hasPageTour(surface) && pageTourRequests > 0;
    if (walkthrough || pageTour) {
      if (walkthrough) learnFirstRunTourPending.set(true);
      setMounted(true);
    }
  }, [mounted, ready, route, surface, replayRequests, pageTourRequests, interviewSetupActive]);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="learn-tour" fallback={null}>
      <Suspense fallback={null}>
        <LearnTours />
      </Suspense>
    </ErrorBoundary>
  );
}

/**
 * Same mounted-once gate for the welcome dock on the free room (Two Sum). Its
 * chunk is fetched only once that problem page is open and the dock is wanted —
 * a "Try free room" request is pending, or a run was left mid-way.
 */
export function WelcomeDockGate() {
  const runtime = useAppRuntime();
  const { route, hubPage, problemFocused, activeItemId } = useWorkspaceNavigation();
  const onProblem = tourSurfaceOf({ route, hubPage, problemFocused }) === 'problem';
  const [mounted, setMounted] = useState(false);
  const [dockTick, setDockTick] = useState(0);
  useEffect(() => {
    if (mounted) return;
    const bump = () => setDockTick((n) => n + 1);
    const stopUrl = subscribeAppUrl(bump);
    const stopRequests = subscribeWelcomeDockRequest(runtime, bump);
    window.addEventListener('popstate', bump);
    return () => {
      stopUrl();
      stopRequests();
      window.removeEventListener('popstate', bump);
    };
  }, [mounted, runtime]);
  useEffect(() => {
    if (!mounted && onProblem && welcomeDockWanted(runtime, activeItemId)) setMounted(true);
  }, [mounted, onProblem, activeItemId, dockTick, runtime]);
  if (!mounted) return null;
  return (
    <ErrorBoundary label="welcome-dock" fallback={null}>
      <Suspense fallback={null}>
        <WelcomeDockHost />
      </Suspense>
    </ErrorBoundary>
  );
}

export function RouteCatalogBoundary({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const { route } = useWorkspaceNavigation();
  const { config, settled, configTrusted } = useSiteConfig();
  const routeEntry = ROUTES[route];
  const routeAvailable =
    routeFeatureAvailability(routeEntry, config, settled, configTrusted) === 'available';
  const catalogRoute = routeNeedsCatalog(route);
  // Parallelize catalog + studio chunks — do not wait for Catalog Suspense first.
  // Keyed on the route: in the render body this ran on every boundary render
  // (each site-config publish), and the learn/plans/workspace targets read a
  // signed-in hint from localStorage on each call.
  useEffect(() => {
    if (!routeAvailable) return;
    if (route === 'interview') prefetchInterviewRoute();
    else if (
      route === 'learn' ||
      route === 'plans' ||
      route === 'learn-memory' ||
      route === 'scratch' ||
      route === 'workspace'
    )
      void prefetchLearnBoot(route, runtime);
  }, [route, routeAvailable, runtime]);
  // A disabled route must not hydrate data or warm chunks before RouteGuard
  // replaces it with the unavailable state.
  if (!routeAvailable) return children;
  if (!catalogRoute) return children;
  return (
    <LazyBoundary fallback={<RouteFallback />}>
      <CatalogSyncHost>{children}</CatalogSyncHost>
    </LazyBoundary>
  );
}
