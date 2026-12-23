import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { TrackId } from '@/content/browse';
import { getLiveCatalog } from '@/content/catalogStore';
import { type CatalogLockViewer } from '@/content/catalogLock';
import type { CanvasMode } from '@/core/types';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pagePath, pushAppUrl, type SimpleEnters } from '@/lib/navigation/appRoute';
import { parsePlansHash, armKeepPlansHash } from '@/lib/navigation/plansRoute';
import { reopenMemoryRoomIfUnchanged } from '@/lib/navigation/memoryRoomRequest';
import { searchForAppPage } from '@/lib/navigation/shareQuery';
import { markLearnOpenStart } from '@/lib/performance/learnLoadTiming';
import {
  getProblemSourceAvailability,
  problemSourceLookupId,
  resolveProblemSourceAvailability,
} from '@/lib/run/problemSourceAvailability';
import { prefetchStudioItemById } from '@/store/learn/prefetchStudioBodies';
import {
  armStageCarry,
  clearCarryUnlessArmed,
  setCarriedStage,
} from '@/store/study/studioStageCarry';
import { writeLastItemId } from '../lastItemId';
import type { AppRoute, HubPage } from '../workspace';
import {
  catalogItemAccessVerdict,
  cleanRouteParam,
  hubPageForItemKind,
  isHardPlanWall,
  OPEN_BURST_MS,
  resolveBackToBrowseTarget,
  sameWorkspaceLocation,
  validBrowseSelection,
  writeBrowseWorkspaceUrl,
  writeProblemWorkspaceUrl,
} from './routeHelpers';

export function useProblemOpenNavigation({
  catalogGeneration,
  mode,
  problemFocused,
  activeItemId,
  viewerRef,
  routeRef,
  modeRef,
  problemFocusedRef,
  activeItemIdRef,
  activeTrackIdRef,
  activeCategoryIdRef,
  hubPageRef,
  mapReturnCourseId,
  libraryReturnScope,
  simpleNav,
  requestPlanUpgrade,
  leaveStudioContext,
  enterPlans,
  setMode,
  setActiveItemId,
  setActiveTopicId,
  setActiveTrackId,
  setActiveCategoryId,
  setProblemFocused,
  setHubPage,
  setRoute,
  showProblemSourceNotice,
}: {
  catalogGeneration: number;
  mode: CanvasMode;
  problemFocused: boolean;
  activeItemId: string;
  viewerRef: React.MutableRefObject<CatalogLockViewer>;
  routeRef: React.MutableRefObject<AppRoute>;
  modeRef: React.MutableRefObject<CanvasMode>;
  problemFocusedRef: React.MutableRefObject<boolean>;
  activeItemIdRef: React.MutableRefObject<string>;
  activeTrackIdRef: React.MutableRefObject<TrackId | null>;
  activeCategoryIdRef: React.MutableRefObject<string | null>;
  hubPageRef: React.MutableRefObject<HubPage>;
  mapReturnCourseId: React.MutableRefObject<string | null>;
  libraryReturnScope: React.MutableRefObject<{
    trackId: TrackId | null;
    categoryId: string | null;
  } | null>;
  simpleNav: { unguarded: SimpleEnters };
  requestPlanUpgrade: (
    itemId: string,
    source: string,
    target?: { mode?: CanvasMode; tab?: string },
  ) => boolean;
  leaveStudioContext: () => void;
  enterPlans: () => void;
  setMode: (mode: CanvasMode) => void;
  setActiveItemId: (id: string) => void;
  setActiveTopicId: (id: string | null) => void;
  setActiveTrackId: (id: TrackId | null) => void;
  setActiveCategoryId: (id: string | null) => void;
  setProblemFocused: (focused: boolean) => void;
  setHubPage: (page: HubPage) => void;
  setRoute: (route: AppRoute) => void;
  showProblemSourceNotice: (itemId: string, itemTitle: string) => void;
}) {
  const runtime = useAppRuntime();
  const problemOpenRequestRef = useRef(0);
  const lastProblemOpenAt = useRef(Number.NEGATIVE_INFINITY);
  const burstWarmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (burstWarmTimer.current != null) clearTimeout(burstWarmTimer.current);
    },
    [],
  );

  const warmOpenedItem = useCallback(
    (itemId: string, readable: boolean) => {
      const now = Date.now();
      const inBurst = now - lastProblemOpenAt.current < OPEN_BURST_MS;
      lastProblemOpenAt.current = now;
      if (burstWarmTimer.current != null) {
        clearTimeout(burstWarmTimer.current);
        burstWarmTimer.current = null;
      }
      if (!readable) return;
      if (!inBurst) {
        prefetchStudioItemById(itemId, runtime);
        return;
      }
      burstWarmTimer.current = setTimeout(() => {
        burstWarmTimer.current = null;
        prefetchStudioItemById(itemId, runtime);
      }, OPEN_BURST_MS);
    },
    [runtime],
  );

  const commitProblemOpen = useCallback(
    (itemId: string, stage?: string, replace = false) => {
      const item = getLiveCatalog(runtime).getItem(itemId);
      if (!item) return false;
      const verdict = catalogItemAccessVerdict(itemId, viewerRef.current, runtime);
      if (isHardPlanWall(verdict)) {
        setCarriedStage(null, runtime);
        if (
          !requestPlanUpgrade(itemId, 'locked-problem', {
            mode: 'learn',
            ...(stage ? { tab: stage } : {}),
          })
        ) {
          simpleNav.unguarded.enterStore();
        }
        return false;
      }
      reopenMemoryRoomIfUnchanged(
        routeRef.current === 'workspace' &&
          modeRef.current === 'learn' &&
          problemFocusedRef.current &&
          activeItemIdRef.current === itemId,
        itemId,
      );
      if (stage) armStageCarry(stage, runtime);
      clearCarryUnlessArmed(runtime);
      if (verdict.read) markLearnOpenStart(itemId, item?.kind);
      warmOpenedItem(itemId, verdict.read);
      writeLastItemId(itemId);
      setActiveItemId(itemId);
      setActiveTopicId(null);
      setMode('learn');
      setProblemFocused(true);
      setHubPage(hubPageForItemKind(item?.kind));
      mapReturnCourseId.current = null;
      setRoute('workspace');
      writeProblemWorkspaceUrl(itemId, 'learn', stage, replace);
      return true;
    },
    [
      activeItemIdRef,
      mapReturnCourseId,
      modeRef,
      problemFocusedRef,
      requestPlanUpgrade,
      routeRef,
      setActiveItemId,
      setActiveTopicId,
      setHubPage,
      setMode,
      setProblemFocused,
      setRoute,
      simpleNav,
      viewerRef,
      warmOpenedItem,
      runtime,
    ],
  );

  const requestProblemOpen = useCallback(
    (id: string, onOpened?: () => void, stage?: string, replace = false) => {
      const requestedId = cleanRouteParam(id);
      if (!requestedId) return false;
      const item = getLiveCatalog(runtime).getItem(requestedId);
      if (!item) {
        setCarriedStage(null, runtime);
        return false;
      }
      const itemId = item.id;
      const requestId = ++problemOpenRequestRef.current;
      const requestedAtUrl = typeof location === 'undefined' ? null : location.href;
      const finish = (replaceEntry = false) => {
        const opened = commitProblemOpen(itemId, stage, replaceEntry);
        if (opened) onOpened?.();
        return opened;
      };
      if (item.kind !== 'problem') return finish(replace);

      const sourceId = problemSourceLookupId(item);
      const source = getProblemSourceAvailability(sourceId, runtime);
      if (source === 'available') return finish(replace);
      if (source === 'unavailable') {
        showProblemSourceNotice(itemId, item.title);
        return false;
      }

      void resolveProblemSourceAvailability(sourceId, runtime).then((available) => {
        if (problemOpenRequestRef.current !== requestId) return;
        if (
          requestedAtUrl !== null &&
          typeof location !== 'undefined' &&
          !sameWorkspaceLocation(requestedAtUrl, location.href)
        ) {
          setCarriedStage(null, runtime);
          return;
        }
        if (!available) {
          if (getProblemSourceAvailability(sourceId, runtime) === 'unavailable') {
            showProblemSourceNotice(itemId, item.title);
          } else {
            finish();
          }
          return;
        }
        finish();
      });
      return false;
    },
    [commitProblemOpen, runtime, showProblemSourceNotice],
  );

  const openProblem = useCallback(
    (id: string, options?: { stage?: string; returnToLibrary?: boolean; replace?: boolean }) => {
      const returnScope = options?.returnToLibrary
        ? validBrowseSelection(activeTrackIdRef.current, activeCategoryIdRef.current)
        : null;
      requestProblemOpen(
        id,
        returnScope
          ? () => {
              libraryReturnScope.current = returnScope;
            }
          : undefined,
        options?.stage,
        options?.replace,
      );
    },
    [activeCategoryIdRef, activeTrackIdRef, libraryReturnScope, requestProblemOpen],
  );

  const enterCourseMap = useCallback(
    (courseId?: string | null) => {
      const clean = cleanRouteParam(courseId ?? undefined);
      leaveStudioContext();
      setMode('learn');
      setRoute('course');
      if (typeof location !== 'undefined') {
        const sub = clean ? `/${encodeURIComponent(clean)}` : '';
        pushAppUrl(`${pagePath('course')}${sub}${searchForAppPage(location.search, 'course')}`);
      }
    },
    [leaveStudioContext, setMode, setRoute],
  );

  const openProblemFromMap = useCallback(
    (id: string, courseId: string) => {
      requestProblemOpen(id, () => {
        mapReturnCourseId.current = cleanRouteParam(courseId) ?? null;
      });
    },
    [mapReturnCourseId, requestProblemOpen],
  );

  const backToBrowse = useCallback(() => {
    if (mapReturnCourseId.current) {
      const courseId = mapReturnCourseId.current;
      mapReturnCourseId.current = null;
      if (typeof history !== 'undefined' && history.length > 1) {
        history.back();
        return;
      }
      enterCourseMap(courseId);
      return;
    }
    if (
      typeof location !== 'undefined' &&
      parsePlansHash(location.hash, pagePath('plans'))?.planId
    ) {
      armKeepPlansHash();
      enterPlans();
      return;
    }
    const curTrackId = activeTrackIdRef.current;
    const curCategoryId = activeCategoryIdRef.current;
    const target = resolveBackToBrowseTarget(
      activeItemIdRef.current,
      curTrackId,
      curCategoryId,
      libraryReturnScope.current,
      runtime,
    );
    if (target.categoryId !== curCategoryId) setActiveCategoryId(target.categoryId);
    if (target.trackId !== curTrackId) setActiveTrackId(target.trackId);
    leaveStudioContext();
    setHubPage('gallery');
    setRoute('workspace');
    writeBrowseWorkspaceUrl(target.trackId, target.categoryId);
  }, [
    activeCategoryIdRef,
    activeItemIdRef,
    activeTrackIdRef,
    enterCourseMap,
    enterPlans,
    leaveStudioContext,
    libraryReturnScope,
    mapReturnCourseId,
    runtime,
    setActiveCategoryId,
    setActiveTrackId,
    setHubPage,
    setRoute,
  ]);

  const reportProblemSourceUnavailable = useCallback(
    (itemId: string, itemTitle: string) => {
      showProblemSourceNotice(itemId, itemTitle);
      if (!problemFocusedRef.current || activeItemIdRef.current !== itemId) return;

      const target = resolveBackToBrowseTarget(
        itemId,
        activeTrackIdRef.current,
        activeCategoryIdRef.current,
        libraryReturnScope.current,
        runtime,
      );
      libraryReturnScope.current = null;
      mapReturnCourseId.current = null;
      setActiveTopicId(null);
      setProblemFocused(false);
      setHubPage('gallery');
      setMode('learn');
      setActiveTrackId(target.trackId);
      setActiveCategoryId(target.categoryId);
      setRoute('workspace');
      writeBrowseWorkspaceUrl(target.trackId, target.categoryId, { replace: true });
    },
    [
      activeCategoryIdRef,
      activeItemIdRef,
      activeTrackIdRef,
      libraryReturnScope,
      mapReturnCourseId,
      problemFocusedRef,
      runtime,
      setActiveCategoryId,
      setActiveTopicId,
      setActiveTrackId,
      setHubPage,
      setMode,
      setProblemFocused,
      setRoute,
      showProblemSourceNotice,
    ],
  );

  const focusedProblemItem = useMemo(() => {
    void catalogGeneration;
    if (!problemFocused || mode !== 'learn') return undefined;
    const item = getLiveCatalog(runtime).getItem(activeItemId);
    return item && item.kind === 'problem' ? item : undefined;
  }, [activeItemId, catalogGeneration, mode, problemFocused, runtime]);
  const focusedSourceId = focusedProblemItem
    ? problemSourceLookupId(focusedProblemItem)
    : undefined;
  const focusedSourceAvailability = focusedSourceId
    ? getProblemSourceAvailability(focusedSourceId, runtime)
    : undefined;
  const sourceCheckQuery = useQuery<boolean>(
    {
      queryKey: ['problem-source-availability', focusedSourceId ?? null, catalogGeneration],
      queryFn: () => resolveProblemSourceAvailability(focusedSourceId!, runtime),
      enabled: Boolean(focusedSourceId && focusedSourceAvailability === 'unknown'),
      staleTime: 0,
      gcTime: 0,
    },
    runtime.queryClient,
  );

  useEffect(() => {
    if (!focusedProblemItem || !focusedSourceId) return;
    if (focusedSourceAvailability === 'available') return;
    if (focusedSourceAvailability === 'unavailable') {
      reportProblemSourceUnavailable(activeItemId, focusedProblemItem.title);
      return;
    }
    if (
      sourceCheckQuery.data !== false ||
      getProblemSourceAvailability(focusedSourceId, runtime) !== 'unavailable' ||
      !problemFocusedRef.current ||
      modeRef.current !== 'learn' ||
      activeItemIdRef.current !== activeItemId
    ) {
      return;
    }
    reportProblemSourceUnavailable(activeItemId, focusedProblemItem.title);
  }, [
    activeItemId,
    activeItemIdRef,
    focusedProblemItem,
    focusedSourceAvailability,
    focusedSourceId,
    modeRef,
    problemFocusedRef,
    reportProblemSourceUnavailable,
    runtime,
    sourceCheckQuery.data,
  ]);

  const enterBrowse = useCallback(
    (
      trackId: TrackId | null = null,
      categoryId: string | null = null,
      opts?: { replace?: boolean },
    ) => {
      const browse = validBrowseSelection(trackId, categoryId);
      setMode('learn');
      setActiveTrackId(browse.trackId);
      setActiveCategoryId(browse.categoryId);
      setActiveTopicId(null);
      leaveStudioContext();
      setHubPage('gallery');
      mapReturnCourseId.current = null;
      setRoute('workspace');
      const reRoot = !browse.trackId && !browse.categoryId;
      writeBrowseWorkspaceUrl(browse.trackId, browse.categoryId, {
        replace:
          opts?.replace === true ||
          (reRoot &&
            routeRef.current === 'workspace' &&
            hubPageRef.current === 'gallery' &&
            !problemFocusedRef.current),
      });
    },
    [
      hubPageRef,
      leaveStudioContext,
      mapReturnCourseId,
      problemFocusedRef,
      routeRef,
      setActiveCategoryId,
      setActiveTopicId,
      setActiveTrackId,
      setHubPage,
      setMode,
      setRoute,
    ],
  );

  const enterWorkspace = useCallback(
    (itemId?: string) => {
      if (itemId) openProblem(itemId);
      else enterBrowse();
    },
    [enterBrowse, openProblem],
  );

  const enterProblemInMode = useCallback(
    (id: string, problemMode: CanvasMode) => {
      if (problemMode === 'learn') {
        requestProblemOpen(id);
        return;
      }
      const requestedId = cleanRouteParam(id);
      if (!requestedId) return;
      const item = getLiveCatalog(runtime).getItem(requestedId);
      if (!item) return;
      const itemId = item.id;
      const verdict = catalogItemAccessVerdict(itemId, viewerRef.current, runtime);
      if (isHardPlanWall(verdict)) {
        if (!requestPlanUpgrade(itemId, `locked-problem:${problemMode}`, { mode: problemMode })) {
          simpleNav.unguarded.enterStore();
        }
        return;
      }
      clearCarryUnlessArmed();
      if (verdict.read) {
        markLearnOpenStart(itemId, item?.kind);
        prefetchStudioItemById(itemId, runtime);
      }
      writeLastItemId(itemId);
      setActiveItemId(itemId);
      setActiveTopicId(null);
      setMode(problemMode);
      setProblemFocused(true);
      setHubPage(hubPageForItemKind(item?.kind));
      mapReturnCourseId.current = null;
      setRoute('workspace');
      writeProblemWorkspaceUrl(itemId, problemMode);
    },
    [
      mapReturnCourseId,
      requestPlanUpgrade,
      requestProblemOpen,
      setActiveItemId,
      setActiveTopicId,
      setHubPage,
      setMode,
      setProblemFocused,
      setRoute,
      simpleNav,
      viewerRef,
      runtime,
    ],
  );

  return useMemo(
    () => ({
      openProblem,
      enterCourseMap,
      openProblemFromMap,
      backToBrowse,
      reportProblemSourceUnavailable,
      enterBrowse,
      enterWorkspace,
      enterProblemInMode,
    }),
    [
      openProblem,
      enterCourseMap,
      openProblemFromMap,
      backToBrowse,
      reportProblemSourceUnavailable,
      enterBrowse,
      enterWorkspace,
      enterProblemInMode,
    ],
  );
}
