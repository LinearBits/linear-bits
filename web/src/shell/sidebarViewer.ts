import { useSyncExternalStore } from 'react';
import { jobsPublicSubpath } from '@/lib/navigation/appRoute';
import { ROUTE_CHROME } from '@/lib/navigation/routeManifest.generated';
import { subscribeSharedAppLocation } from '@/lib/navigation/useAppLocation';
import { useAuthOptional } from '@/platform/session/authContext';
import { readSignedInHint } from '@/store/auth/signedInHint';
import { useWorkspaceNavigation, type AppRoute } from '@/store/workspace';
import { useLearnMapOnScreen } from './learnMapPresence';

/**
 * Marketing / standalone surfaces keep their own layout — every other routed
 * page gets the global navigation sidebar beside the main region, for guests
 * and signed-in learners alike (see {@link useSidebarViewer}). A page opts out
 * with `chrome.sidebar` in its `*.route.ts`: `false` for none, `'rail'` for the
 * unified platform rail only, `'immersive'` for that rail auto-collapsed as its
 * hover-expand icon strip, and `chrome.sidebarHidden: true` for 0px hidden +
 * header slide-over drawer.
 */
const SIDEBAR_FREE_ROUTES: ReadonlySet<AppRoute> = new Set<AppRoute>([
  ...ROUTE_CHROME.sidebarFree,
  'not-found',
]);

export function isSidebarFreeSurface(
  route: AppRoute,
  canvasVariant: 'plain' | 'interview',
): boolean {
  return SIDEBAR_FREE_ROUTES.has(route) || (route === 'workspace' && canvasVariant === 'interview');
}

/** Routes in `SIDEBAR_FREE_ROUTES` that still mount the unified platform sidebar rail (`chrome.sidebar: 'rail' | 'immersive'`). */
const UNIFIED_ERP_RAIL_EXTRA: ReadonlySet<AppRoute> = new Set(ROUTE_CHROME.unifiedRail);

/**
 * Tier 1 full-canvas / inner-sidebar routes (`chrome.sidebarHidden: true`):
 * hide the persistent desktop sidebar completely (0px) and open it on demand
 * from the header toggle as a slide-over drawer so the stage/inner tree never shifts.
 */
const HIDDEN_SIDEBAR_ROUTES: ReadonlySet<AppRoute> = new Set(ROUTE_CHROME.hiddenSidebar);

/** Public marketing and guest-flow paths under `/erp` that render without the app rail. */
const ERP_PUBLIC_OR_GUEST_PREFIXES = [
  '/erp/site',
  '/erp/welcome',
  '/erp/product',
  '/erp/features',
  '/erp/pricing',
  '/erp/solutions',
  '/erp/legal',
  '/erp/interview',
  '/erp/workflow/share',
  '/erp/workflow/shared',
  '/erp/accept-invite',
  '/erp/onboarding',
  '/erp/customer-signup',
] as const;

/** Dense ERP canvas / studio builders where the sidebar hides to 0px + header slide-over drawer. */
const ERP_HIDDEN_SIDEBAR_PREFIXES = ['/erp/workflow/canvas', '/erp/workflow/logic-studio'] as const;

function isErpPublicOrGuestPath(pathname: string, search = ''): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/erp') {
    const params = new URLSearchParams(search);
    return !params.has('tenant') && !params.has('company');
  }
  return ERP_PUBLIC_OR_GUEST_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`),
  );
}

export function isErpCanvasPath(pathname: string): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return ERP_HIDDEN_SIDEBAR_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`),
  );
}

export function isJobsResumeEditorPath(pathname: string, search = ''): boolean {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/jobs/resumes/')) return true;
  if (clean === '/jobs/resumes') {
    const params = new URLSearchParams(search);
    return params.get('view') === 'editor';
  }
  return false;
}

const readErpPublicPage = () =>
  typeof location !== 'undefined' && isErpPublicOrGuestPath(location.pathname, location.search);

const readErpCanvasPage = () =>
  typeof location !== 'undefined' && isErpCanvasPath(location.pathname);

const readJobsResumeEditorPage = () =>
  typeof location !== 'undefined' && isJobsResumeEditorPath(location.pathname, location.search);

/** True on public `/erp` overview, `/erp/pricing`, or unauthenticated guest flows (no app rail). */
export function useErpPublicPage(route: AppRoute | undefined): boolean {
  return useSyncExternalStore(
    subscribeSharedAppLocation,
    route === 'erp' ? readErpPublicPage : notPublic,
    notPublic,
  );
}

/**
 * Tier 2 mid-density / immersive surfaces auto-collapse the rail to its 48px
 * hover-expand strip (never pin-pushing even when the user chose Expanded).
 */
const IMMERSIVE_RAIL_ROUTES: ReadonlySet<AppRoute> = new Set(ROUTE_CHROME.immersiveRail);

export function isUnifiedErpRailSurface(
  route: AppRoute | undefined,
  canvasVariant: 'plain' | 'interview',
  cmsSlug: string | null,
): boolean {
  if (!route || cmsSlug || (route === 'workspace' && canvasVariant === 'interview')) return false;
  return !SIDEBAR_FREE_ROUTES.has(route) || UNIFIED_ERP_RAIL_EXTRA.has(route);
}

export function isImmersiveRailSurface(route: AppRoute | undefined): boolean {
  return route != null && IMMERSIVE_RAIL_ROUTES.has(route);
}

export function isHiddenSidebarRoute(route: AppRoute | undefined): boolean {
  return route != null && HIDDEN_SIDEBAR_ROUTES.has(route);
}

/**
 * True on Tier 1 full-canvas / inner-sidebar screens where the desktop sidebar
 * hides completely (0px) and opens on demand from the header slide-over button:
 * - Static full-canvas / inner-sidebar routes (Big O City, Palaces, Memory House,
 *   Rooms Studio, Tech Encyclopedia, Experiments, Games)
 * - Open coding problem studio (`/learn/studio` with `problemFocused`)
 * - Jobs Resume Editor Studio (`/jobs/resumes?view=editor…`)
 * - ERP workflow canvas & logic studio (`/erp/workflow/canvas/…`, `/erp/workflow/logic-studio`)
 */
export function useHiddenSidebarSurface(
  route: AppRoute | undefined,
  problemFocused: boolean,
): boolean {
  const jobsEditor = useSyncExternalStore(
    subscribeSharedAppLocation,
    route === 'jobs' ? readJobsResumeEditorPage : notPublic,
    notPublic,
  );
  const erpCanvas = useSyncExternalStore(
    subscribeSharedAppLocation,
    route === 'erp' ? readErpCanvasPage : notPublic,
    notPublic,
  );
  if (!route) return false;
  if (isHiddenSidebarRoute(route)) return true;
  if (route === 'workspace' && problemFocused) return true;
  if (route === 'jobs' && jobsEditor) return true;
  if (route === 'erp' && erpCanvas) return true;
  return false;
}

const readJobsPublicPathname = () =>
  typeof location !== 'undefined' ? location.pathname.replace(/\/+$/, '') || '/' : '';
const notPublic = () => false;
const noPathname = () => '';

/**
 * Whether this is a public Jobs page (a shared résumé, the extension's privacy
 * and support pages, the `/jobs/overview` showcase, or the signed-out `/jobs`
 * landing). Visitors on these screens see the shared LandingShell with no rail.
 */
export function useJobsPublicPage(route: AppRoute | undefined): boolean {
  const pathname = useSyncExternalStore(
    subscribeSharedAppLocation,
    route === 'jobs' ? readJobsPublicPathname : noPathname,
    noPathname,
  );
  const auth = useAuthOptional();
  if (route !== 'jobs' || !pathname) return false;
  if (jobsPublicSubpath(pathname) != null) return true;
  if (pathname === '/jobs/overview') return true;
  if (pathname === '/jobs') {
    if (auth == null) return true;
    const verified =
      auth.configured && !auth.isAnonymous && (auth.profile != null || Boolean(auth.userId));
    if (verified) return false;
    const undecided = auth.loading || auth.authUnavailable || !auth.configured;
    return !(undecided && readSignedInHint());
  }
  return false;
}

/**
 * Routes that never show the document-tab strip (`chrome.tabs: false`). Every other signed-in app
 * route opens in a tab — including the rail-free immersive surfaces (BigO
 * City, Memory House, Dojo, Articles). The admin console has its own module
 * navigation and stays clear.
 */
export const TAB_STRIP_FREE_ROUTES: ReadonlySet<AppRoute> = new Set<AppRoute>([
  ...ROUTE_CHROME.tabStripFree,
  'not-found',
]);

/**
 * Public marketing pages (`chrome.marketing`): guests get the compact primary pill set here even
 * though the rail is absent — a wall of icon pills above a pricing page is
 * noise, and these pages carry their own in-page navigation.
 */
export const MARKETING_ROUTES: ReadonlySet<AppRoute> = new Set(ROUTE_CHROME.marketing);

/**
 * Whether the global sidebar renders for this visitor. It is global: guests
 * get the same map a signed-in learner does (their reviews row offers a free
 * sign-in instead). Outside an AuthProvider (unit tests) there is no viewer,
 * so there is no sidebar.
 */
export function useSidebarViewer(): boolean {
  return useAuthOptional() != null;
}

/**
 * Whether Learn's sidebar map is on screen for the current route — the header
 * and the account menu read this to drop every destination it already lists.
 * The map lives in the unified rail now, which shows it only while expanded
 * (and on phones only while open), so the route alone no longer says so.
 */
export function useSidebarCarriesMap(): boolean {
  const viewer = useSidebarViewer();
  const { route, canvasVariant } = useWorkspaceNavigation();
  const mapOnScreen = useLearnMapOnScreen();
  return viewer && mapOnScreen && route != null && !isSidebarFreeSurface(route, canvasVariant);
}

/**
 * Whether the current visitor is a signed-in learner as far as LAYOUT is
 * concerned — the audience for the document tab strip (a guest reading /pricing
 * must not meet a lone "Pricing ×" tab).
 *
 * Verified session state is the only authority — but AuthProvider boots with
 * `loading` and `isAnonymous` both true, so a signed-in learner's cold load
 * would paint no strip, then mount it once `/api/auth/me` answers, shoving
 * every route element down. While the verdict is still pending (loading, API
 * unreachable, or health check not yet green) the last verified session's
 * layout hint keeps the strip where it was; a wrong hint costs one frame of
 * chrome and nothing else — it never grants data or a route.
 */
export function useTabStripViewer(): boolean {
  const auth = useAuthOptional();
  if (auth == null) return false;
  const verified = auth.configured && !auth.isAnonymous && auth.profile != null;
  if (verified) return true;
  const undecided = auth.loading || auth.authUnavailable || !auth.configured;
  return undecided && readSignedInHint();
}
