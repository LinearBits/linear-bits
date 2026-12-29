import React, { useState } from 'react';
import { flushSync } from 'react-dom';
import ReactDOM from 'react-dom/client';
import { ErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import {
  installVitePreloadErrorRecovery,
  reloadOnceForStaleChunk,
} from '@/lib/runtime/staleChunkRecovery';
import { initErrorMonitoring } from '@/lib/observability/reportError';
import { installBackendStatus } from '@/lib/network/backendStatus';
import { installStorageWriteMonitor } from '@/store/persistence/storage';
import { installSyncStatus } from '@/store/persistence/sync/syncStatus';
import { captureFirstTouchCampaign } from '@/lib/analytics/acquisitionCampaign';
import { noteCheckoutReturn } from '@/platform/api/catalogFreshness';
import { initProductAnalytics } from '@/lib/analytics/posthogClient';
import { loadAnalyticsRuntimeConfig } from '@/lib/analytics/runtimeConfig';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { holdPrerenderShell } from '@/lib/runtime/prerenderShellHold';
import App from './App';
import { applyStoredAppearanceBeforePaint } from '@/store/workspace/workspace';
import { hasDecided, subscribeConsent } from '@/lib/consent/consentStore';
import {
  registerAccountSessionRefresh,
  registerAccountSessionReset,
} from '@/lib/session/accountSession';
import {
  ensureRuntimeQueries,
  registerQueryRuntimeLoader,
  setBootAccountSessionCleanup,
} from '@/lib/runtime/queryRuntimeBootstrap';
import { readCurrentPage, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { installBackForwardGate } from '@/lib/navigation/backForwardGate';
import { prefetchLearnBoot } from '@/shell/routing/prefetchLearnChunks';
import { learnBootTargetFromPathname, prefetchInterviewRoute } from '@/shell/prefetchRouteChunks';
import { markLearnRouteBootStart } from '@/lib/performance/learnLoadTiming';
import { scheduleBaseFontsLoaded } from '@/lib/runtime/externalFonts';
import { afterRoutePaint } from '@/lib/runtime/afterRoutePaint';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { RouteFallback } from '@/shell/RouteFallback';
// Landing-critical CSS only. Full theme packs and studio shell load on demand.
import './index.css';
import './styles/themes/archival-diorama.css';
import './styles/archival-diorama.css';

const CookieConsentBanner = React.lazy(() =>
  import('@/shell/consent/CookieConsentBanner').then((module) => ({
    default: module.CookieConsentBanner,
  })),
);

// Before anything else can throw. No-ops without VITE_SENTRY_DSN, and the SDK
// itself is a dynamic import so a build without one never downloads it.
scheduleBaseFontsLoaded();
captureFirstTouchCampaign();
// Before anything else listens for Back or Forward.
installBackForwardGate();
// Idle-scheduled and lazy: counts a share-link landing without touching first paint.
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('ref')) {
  void import('@/surfaces/account/profile/referralVisit')
    .then(({ scheduleReferralVisit }) => scheduleReferralVisit())
    .catch(() => undefined);
}
// Apply theme/cb/preset from URL or local defaults before the first React paint.
applyStoredAppearanceBeforePaint();

// Start the cold Learn graph before deferred utility CSS and the provider tree.
// The shared memoized import promises are reused by lazy() when React mounts.
const runtime = currentAppRuntime();
initErrorMonitoring(afterRoutePaint, runtime);
installBackendStatus(runtime);
installStorageWriteMonitor(runtime);
installSyncStatus(runtime);
void loadAnalyticsRuntimeConfig(false, runtime);
initProductAnalytics(runtime);
// Before any checkout handler strips `?billing=`: the first catalog pull after a
// Stripe return must not reuse the pre-checkout copy from the HTTP cache.
noteCheckoutReturn(undefined, runtime);
registerQueryRuntimeLoader(runtime, async (rt) => {
  const { connectRuntimeQueries } = await import('@/platform/api/query/runtimeQueries');
  return connectRuntimeQueries(rt);
});
{
  const stopBootReset = registerAccountSessionReset(() => runtime.resetAccountState());
  const stopBootRefresh = registerAccountSessionRefresh(() => runtime.refreshAccountState());
  setBootAccountSessionCleanup(runtime, () => {
    stopBootReset();
    stopBootRefresh();
  });
}
if (readCurrentPage() === 'home') {
  afterRoutePaint(() => {
    void ensureRuntimeQueries(runtime).catch(() => undefined);
  });
} else {
  void ensureRuntimeQueries(runtime).catch(() => undefined);
}

const initialLearnBootTarget =
  typeof window === 'undefined' ? null : learnBootTargetFromPathname(window.location.pathname);
const routeChunks = initialLearnBootTarget
  ? prefetchLearnBoot(initialLearnBootTarget, runtime)
  : null;
if (initialLearnBootTarget) {
  markLearnRouteBootStart(initialLearnBootTarget);
} else if (
  typeof window !== 'undefined' &&
  window.location.pathname.replace(/\/+$/, '').startsWith('/interview')
) {
  prefetchInterviewRoute();
}

if (typeof window !== 'undefined') {
  installVitePreloadErrorRecovery();
}

// Register the Workbox service worker generated by vite-plugin-pwa.
// Only active in production builds to avoid stale-cache issues in dev.
if (import.meta.env.PROD) {
  const registerServiceWorker = () => {
    void Promise.all([
      import('virtual:pwa-register'),
      import('@/lib/runtime/installServiceWorker'),
      import('@/store/persistence/sync/syncSession'),
    ])
      .then(([pwaModule, { installServiceWorker }, { allSyncs }]) => {
        installServiceWorker(pwaModule, () => {
          for (const engine of allSyncs()) engine.flush();
        });
      })
      .catch((error: unknown) => {
        console.error('Unable to register LinearBits service worker.', error);
        reportCrash(error, { where: 'service-worker-register' });
      });
  };

  if (document.readyState === 'complete') {
    registerServiceWorker();
  } else {
    window.addEventListener('load', registerServiceWorker, { once: true });
  }
}

function BootErrorBoundary({ children }: React.PropsWithChildren) {
  const [reloading, setReloading] = useState(false);

  return (
    <ErrorBoundary
      onError={(error, info) => {
        console.error('LinearBits render failed.', error);
        if (reloadOnceForStaleChunk(error)) {
          setReloading(true);
          return;
        }
        // Both sinks, not just Sentry: with no DSN configured a boot white-screen
        // was the one crash that reached neither reporter.
        reportCrash(error, {
          where: 'boot-boundary',
          extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
        });
      }}
      fallback={({ error }) => {
        if (reloading) {
          return (
            <main className="boot-shell" aria-label="LinearBits is reloading">
              <section className="boot-card">
                <span className="boot-mark" aria-hidden="true">
                  LB
                </span>
                <h1>Updating LinearBits…</h1>
                <p>A newer version is available. Reloading to restore the session.</p>
              </section>
            </main>
          );
        }
        const message = error.message || 'Unknown startup error';
        return (
          <main className="boot-shell" aria-label="LinearBits could not start">
            <section className="boot-card">
              <span className="boot-mark" aria-hidden="true">
                LB
              </span>
              <h1>LinearBits needs a reload</h1>
              <p>The workspace hit a startup error. Refresh the page to restore the session.</p>
              {/* Collapsed like shell/ErrorBoundary: the raw throw message is for
                  a bug report, not the learner. */}
              <details className="boot-card__detail">
                <summary>Technical details</summary>
                <code>{message}</code>
              </details>
              <button
                tabIndex={0}
                type="button"
                className="boot-card__reload"
                onClick={() => location.reload()}
              >
                Reload
              </button>
            </section>
          </main>
        );
      }}
    >
      {children}
    </ErrorBoundary>
  );
}

function subscribeConsentRoute(listener: () => void): () => void {
  const unsubscribe = subscribeAppUrl(listener);
  window.addEventListener('popstate', listener);
  return () => {
    unsubscribe();
    window.removeEventListener('popstate', listener);
  };
}

function subscribeCoreStylesReady(listener: () => void): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return () => {};
  }
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-core-styles-ready'],
  });
  return () => observer.disconnect();
}

function ConsentRoot({ staticBanner }: { staticBanner: Element | null }) {
  const decided = React.useSyncExternalStore(subscribeConsent, hasDecided, () => true);
  const page = React.useSyncExternalStore(subscribeConsentRoute, readCurrentPage, () => null);
  const coreStylesReady = React.useSyncExternalStore(
    subscribeCoreStylesReady,
    () =>
      typeof document !== 'undefined' &&
      document.documentElement.hasAttribute('data-core-styles-ready'),
    () => true,
  );
  const hidden = decided || page === 'admin' || page === 'erp';
  const keepStaticBanner =
    !hidden &&
    !!staticBanner?.isConnected &&
    (coreStylesReady ||
      (typeof document !== 'undefined' && !!document.querySelector('link[data-core-style]')));

  React.useLayoutEffect(() => {
    if (!keepStaticBanner) staticBanner?.remove();
  }, [keepStaticBanner, staticBanner]);

  if (hidden || keepStaticBanner) return null;
  return (
    <React.Suspense fallback={null}>
      <CookieConsentBanner />
    </React.Suspense>
  );
}

const rootElement = document.getElementById('root');
const consentElement = document.getElementById('consent-react-root');
const bootPage = readCurrentPage();
const staticConsentBanner = document.querySelector('#consent-root > [data-boot-consent]');
if (hasDecided() || bootPage === 'admin' || bootPage === 'erp') staticConsentBanner?.remove();

if (!rootElement || !consentElement) {
  throw new Error('LinearBits could not find its root elements.');
}

type RootHandle = ReturnType<typeof ReactDOM.createRoot>;
const rootStore = globalThis as unknown as {
  __linearPadRoot__?: RootHandle;
  __linearPadConsentRoot__?: RootHandle;
  __linearPadBootGen__?: number;
};

// Drop HMR-reused roots before creating new ones. A reused ReactDOM root keeps
// the previous React dispatcher; after Vite re-optimizes `react` / `react-dom`
// the next render then throws `useSyncExternalStore` of null.
if (rootStore.__linearPadConsentRoot__) {
  rootStore.__linearPadConsentRoot__.unmount();
  delete rootStore.__linearPadConsentRoot__;
}
if (rootStore.__linearPadRoot__) {
  rootStore.__linearPadRoot__.unmount();
  delete rootStore.__linearPadRoot__;
}

consentElement.replaceChildren();
rootStore.__linearPadConsentRoot__ = ReactDOM.createRoot(consentElement);
flushSync(() =>
  rootStore.__linearPadConsentRoot__?.render(<ConsentRoot staticBanner={staticConsentBanner} />),
);
const root = ReactDOM.createRoot(rootElement);
rootStore.__linearPadRoot__ = root;
// Remount the boundary on each main.tsx HMR so a prior crash does not stick forever.
rootStore.__linearPadBootGen__ = (rootStore.__linearPadBootGen__ ?? 0) + 1;
const bootGeneration = rootStore.__linearPadBootGen__;

const renderApplication = () => {
  if (rootStore.__linearPadBootGen__ !== bootGeneration) return;
  holdPrerenderShell(rootElement);
  root.render(
    <React.StrictMode>
      <BootErrorBoundary key={bootGeneration}>
        <RuntimeProvider runtime={runtime}>
          <App />
        </RuntimeProvider>
      </BootErrorBoundary>
    </React.StrictMode>,
  );
};

const chromeStyles = Promise.all([
  import('@/styles/landing-chrome.css'),
  import('@/styles/theme-cb-layer.css'),
]);
const dashboardCriticalStyles = import('@/styles/learn-dashboard-critical.css');
const utilityStyles = import('@/styles/app-utilities.css');
const handleUtilityStyleError = (error: unknown) => {
  console.error('Unable to load LinearBits shell styles.', error);
  if (reloadOnceForStaleChunk(error)) return;
  reportCrash(error, { where: 'boot-styles' });
};

// Mounting the app also mounts the rail, extensions, banners and tours, whose
// ~100 chunks share the connection with the page's own and push it seconds back
// on a slow link. So the page's chunks and layout CSS get a bounded head start,
// under the static shell or, where that shell has no copy, the route skeleton.
const ROUTE_HOLD_MS = 4_000;
const SKELETON_DELAY_MS = 120;
const routeReady = Promise.race([
  Promise.allSettled([routeChunks, utilityStyles, chromeStyles]),
  new Promise((resolve) => window.setTimeout(resolve, ROUTE_HOLD_MS)),
]);
const shellHasCopy =
  document.documentElement.getAttribute('data-boot-route') !== 'app' ||
  rootElement.querySelector('.seo-prerender-shell') !== null;

// Keep the static boot shell visible until the nonblocking core stylesheet
// applies, so a fast JavaScript response cannot paint an unstyled route.
const coreStyleLink = document.querySelector<HTMLLinkElement>('link[data-core-style]');
if (coreStyleLink) {
  let started = false;
  let timeout: number;
  const startApplication = () => {
    if (started) return;
    started = true;
    window.clearTimeout(timeout);
    renderApplication();
  };
  const startWhenStyled = () => {
    void routeReady.then(startApplication);
    if (shellHasCopy) return;
    window.setTimeout(() => {
      if (!started) root.render(<RouteFallback />);
    }, SKELETON_DELAY_MS);
  };
  coreStyleLink.addEventListener('load', startWhenStyled, { once: true });
  coreStyleLink.addEventListener('error', startWhenStyled, { once: true });
  timeout = window.setTimeout(startApplication, 15_000);
  if (document.documentElement.hasAttribute('data-core-styles-ready')) startWhenStyled();
} else {
  renderApplication();
}
void chromeStyles.catch(handleUtilityStyleError);
void dashboardCriticalStyles.catch(handleUtilityStyleError);
void utilityStyles.catch(handleUtilityStyleError);
