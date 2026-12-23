import { useCallback, useEffect, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { TrackId } from '@/content/browse';
import { getLiveCatalog } from '@/content/catalogStore';
import type { CatalogLockViewer } from '@/content/catalogLock';
import { normalizeCanvasMode, type CanvasMode } from '@/core/types';
import {
  currentAppHref,
  parsePageFromPathname,
  pushAppUrl,
  redirectLegacyLearnPath,
  redirectLoginPath,
  redirectMovedPath,
  registerShellPageSync,
  replaceAppUrl,
  subscribeAppUrl,
  writeAppUrl,
} from '@/lib/navigation/appRoute';
import { hrefWithGlobalOverlays, hrefWithoutOverlays } from '@/lib/navigation/overlayRoute';
import { confirmPendingRecordingNavigation } from '@/lib/navigation/pendingRecordingGuard';
import { markLearnOpenStart } from '@/lib/performance/learnLoadTiming';
import { prefetchStudioItemById } from '@/store/learn/prefetchStudioBodies';
import { initialBrowseFromHash } from '@/store/navigation/browseNavigation';
import {
  readShareFromUrl,
  resolveShareItemId,
  writeShareToUrl,
} from '@/store/navigation/shareState';
import { requestStopPlanRun } from '@/store/learn/planRunStop';
import type { AppRoute, HubPage } from '../workspace';
import {
  catalogItemAccessVerdict,
  hubPageForItemKind,
  initialCanvasVariant,
  initialHubPage,
  isCanvasFocus,
  isHardPlanWall,
  portableShareState,
  resolveRouteFromLocation,
  runLegacyAppRedirects,
  shareRouteApplies,
  validBrowseSelection,
  redirectLegacyMemoryPathname,
  redirectLegacyVimPathname,
} from './routeHelpers';

export function useLocationSync({
  planStillUnread,
  planUnreadRef,
  viewerRef,
  mapReturnCourseId,
  leaveStudioContext,
  requestPlanUpgrade,
  setMode,
  setActiveItemId,
  setActiveTopicId,
  setActiveTrackId,
  setActiveCategoryId,
  setProblemFocused,
  setCanvasVariant,
  setHubPage,
  setRoute,
}: {
  planStillUnread: boolean;
  planUnreadRef: React.MutableRefObject<boolean>;
  viewerRef: React.MutableRefObject<CatalogLockViewer>;
  mapReturnCourseId: React.MutableRefObject<string | null>;
  leaveStudioContext: () => void;
  requestPlanUpgrade: (
    itemId: string,
    source: string,
    target?: { mode?: CanvasMode; tab?: string },
  ) => boolean;
  setMode: (mode: CanvasMode) => void;
  setActiveItemId: (id: string) => void;
  setActiveTopicId: (id: string | null) => void;
  setActiveTrackId: (id: TrackId | null) => void;
  setActiveCategoryId: (id: string | null) => void;
  setProblemFocused: (focused: boolean) => void;
  setCanvasVariant: (variant: 'plain' | 'interview') => void;
  setHubPage: (page: HubPage) => void;
  setRoute: (route: AppRoute) => void;
}) {
  const runtime = useAppRuntime();
  const deferredLocationSyncRef = useRef(false);

  const syncFromLocation = useCallback(() => {
    if (typeof location === 'undefined') return;
    redirectLoginPath();
    redirectLegacyVimPathname();
    redirectLegacyMemoryPathname();
    redirectLegacyLearnPath();
    redirectMovedPath();
    if (runLegacyAppRedirects(null)) return;

    const nextShared = readShareFromUrl();
    if (parsePageFromPathname(location.pathname) === 'workspace') {
      if (nextShared?.page === 'dashboard' || nextShared?.page === 'plans') {
        const hub = nextShared.page === 'plans' ? 'plans' : 'learn';
        setActiveTrackId(null);
        setActiveCategoryId(null);
        if (hub === 'plans') setActiveTopicId(null);
        leaveStudioContext();
        setHubPage(hub === 'plans' ? 'plans' : 'dashboard');
        setRoute(hub);
        writeAppUrl(hub);
        deferredLocationSyncRef.current = false;
        return;
      }
    }
    const nextShareApplies = shareRouteApplies(location.pathname);
    const nextCanvasFocus = nextShareApplies && isCanvasFocus(nextShared);
    const nextItemId = nextShareApplies ? resolveShareItemId(nextShared) : undefined;
    const nextRoute = resolveRouteFromLocation(nextShared);
    const browse = initialBrowseFromHash(location.hash, nextItemId, location.pathname, runtime);

    if (nextItemId) {
      const heldVerdict = catalogItemAccessVerdict(nextItemId, viewerRef.current, runtime);
      if (isHardPlanWall(heldVerdict) && planUnreadRef.current) {
        deferredLocationSyncRef.current = true;
        return;
      }
    }
    deferredLocationSyncRef.current = false;

    mapReturnCourseId.current = null;
    setRoute(nextRoute);
    setCanvasVariant(initialCanvasVariant(nextShareApplies ? nextShared : null));

    if (nextCanvasFocus) {
      setMode('visualize');
      setProblemFocused(false);
      setActiveTrackId(null);
      setActiveCategoryId(null);
      setActiveTopicId(null);
      return;
    }

    if (nextItemId) {
      const verdict = catalogItemAccessVerdict(nextItemId, viewerRef.current, runtime);
      if (isHardPlanWall(verdict)) {
        setProblemFocused(false);
        setHubPage('gallery');
        if (!requestPlanUpgrade(nextItemId, 'locked-problem-history')) {
          setRoute('pricing');
          writeAppUrl('pricing', '', { replace: true });
          return;
        }
        setRoute('workspace');
        writeShareToUrl({ ...portableShareState(), page: 'gallery' }, { replace: true });
        return;
      }
      const item = getLiveCatalog(runtime).getItem(nextItemId);
      if (verdict.read) {
        markLearnOpenStart(nextItemId, item?.kind);
        prefetchStudioItemById(nextItemId, runtime);
      }
      setActiveItemId(nextItemId);
      setActiveTopicId(null);
      setMode(nextShared?.mode ? normalizeCanvasMode(nextShared.mode) : 'learn');
      setProblemFocused(true);
      setHubPage(hubPageForItemKind(item?.kind));
      const problemBrowse = validBrowseSelection(nextShared?.trackId, nextShared?.categoryId);
      setActiveTrackId(problemBrowse.trackId);
      setActiveCategoryId(problemBrowse.categoryId);
      return;
    }

    setProblemFocused(false);
    requestStopPlanRun();
    setActiveTopicId(browse.topicId);
    const nextBrowse =
      nextShareApplies && (nextShared?.trackId || nextShared?.categoryId)
        ? validBrowseSelection(nextShared.trackId, nextShared.categoryId)
        : validBrowseSelection(browse.trackId, browse.categoryId);
    setActiveCategoryId(nextBrowse.categoryId);
    setActiveTrackId(nextBrowse.trackId);

    if (
      nextRoute === 'learn' ||
      nextRoute === 'learn-memory' ||
      nextRoute === 'plans' ||
      nextRoute === 'course' ||
      nextRoute === 'workspace' ||
      nextRoute === 'mobile'
    ) {
      setMode('learn');
    }

    setHubPage(
      initialHubPage(
        nextRoute,
        false,
        getLiveCatalog(runtime).firstItemId,
        nextShareApplies ? nextShared : null,
        runtime,
      ),
    );
  }, [
    leaveStudioContext,
    mapReturnCourseId,
    planUnreadRef,
    requestPlanUpgrade,
    setActiveCategoryId,
    setActiveItemId,
    setActiveTopicId,
    setActiveTrackId,
    setCanvasVariant,
    setHubPage,
    setMode,
    setProblemFocused,
    setRoute,
    viewerRef,
    runtime,
  ]);

  useEffect(() => {
    if (planStillUnread || !deferredLocationSyncRef.current) return;
    deferredLocationSyncRef.current = false;
    syncFromLocation();
  }, [planStillUnread, syncFromLocation]);

  const lastRenderedUrl = useRef(
    typeof location === 'undefined' ? '' : `${location.pathname}${location.search}${location.hash}`,
  );
  if (typeof location !== 'undefined') {
    lastRenderedUrl.current = `${location.pathname}${location.search}${location.hash}`;
  }

  useEffect(() => registerShellPageSync(syncFromLocation), [syncFromLocation]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let shownHref = currentAppHref();
    const track = () => {
      shownHref = currentAppHref();
    };
    const onPopState = () => {
      const previous = shownHref;
      shownHref = currentAppHref();
      if (hrefWithoutOverlays(shownHref) === hrefWithoutOverlays(previous)) return;
      if (!confirmPendingRecordingNavigation()) {
        pushAppUrl(lastRenderedUrl.current);
        return;
      }
      syncFromLocation();
    };
    const stopTracking = subscribeAppUrl(track);
    window.addEventListener('hashchange', track);
    window.addEventListener('popstate', onPopState);
    return () => {
      stopTracking();
      window.removeEventListener('hashchange', track);
      window.removeEventListener('popstate', onPopState);
    };
  }, [syncFromLocation]);

  const navigateToAppUrl = useCallback(
    (url: string, opts?: { replace?: boolean }) => {
      const target = url.trim();
      if (!target || typeof location === 'undefined') return;
      if (!target.startsWith('/') || target.startsWith('//')) return;
      try {
        if (new URL(target, location.href).origin !== location.origin) return;
      } catch {
        return;
      }
      if (opts?.replace) replaceAppUrl(hrefWithGlobalOverlays(target));
      else pushAppUrl(hrefWithGlobalOverlays(target));
      syncFromLocation();
    },
    [syncFromLocation],
  );

  return { navigateToAppUrl };
}
