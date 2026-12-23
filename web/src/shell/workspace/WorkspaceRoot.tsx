import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  useWorkspaceAppearance,
  useWorkspaceChrome,
  useWorkspaceNavigation,
} from '@/store/workspace';
import { readShareFromUrl } from '@/store/navigation';
import { getSiblingItems } from '@/content/browse';
import { getLiveCatalogSource, useLiveCatalog } from '@/content/catalogLive';
import type { Catalog } from '@/content/catalog';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Item } from '@/content/types';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { useNarration } from '@/hooks/useNarration';
import { useSoundCues } from '@/hooks/useSoundCues';
import { cn } from '@/lib/utils/cn';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { ModeRouter } from '@/shell/workspace/ModeRouter';
import { WorkspaceLoadingFallback } from '@/shell/workspace/RuntimeErrorFallback';
import { setShortcutsHelpOpen, useShortcutsHelpOpen } from '@/shell/workspace/shortcutsHelpStore';
import { useWorkspaceKeyboard } from '@/shell/workspace/useWorkspaceKeyboard';
import { useWorkspaceRuntime } from '@/hooks/useWorkspaceRuntime';
import {
  PlanProvider,
  usePlanActions,
  usePlanRunState,
} from '../../surfaces/learning/learn/plans/PlanContext';
import { carryCurrentStage } from '@/store/study/studioStageCarry';
import { openGlobalSearch } from '@/lib/search/searchEvents';
import { useLearningStateResolver } from '@/store/study';
import { useCourseCompletionLatch } from '@/hooks/useCourseCompletionLatch';
import { useAuthOptional } from '@/platform/session/authContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  mockAssessmentAudienceForAuth,
  useMockAssessmentHasSession,
} from '@/store/interview/mockAssessmentStore';

// Hub chrome styles — static import owned only by Workspace (see learnStudioCss).
// ensureLearnStudioCssLoaded() also warms the same file for client navigations
// and for routes that never mount Workspace (Scene Book, Course map).
import '@/styles/learnStudioCss';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import { ensureCanvasFlowCssLoaded } from '@/styles/ensureWorkspaceCss';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  isClassroomModeEnabled,
  isPlaybackReadOnly,
  prefsFromCollabRuntime,
} from '@/surfaces/collaboration/collab/classroomMode';

import { AnimationVariantContext } from '@/shell/animationVariantContext';

const MobileTransportSheet = lazy(() =>
  import('@/surfaces/collaboration/canvas/ui/MobileTransportSheet').then((module) => ({
    default: module.MobileTransportSheet,
  })),
);
const PlanTray = lazy(() =>
  import('../../surfaces/learning/learn/plans/PlanTray').then((module) => ({
    default: module.PlanTray,
  })),
);
const VariantSwitcher = lazy(() =>
  import('@/shell/VariantSwitcher').then((module) => ({
    default: module.VariantSwitcher,
  })),
);
const MockAssessmentRunner = lazy(() =>
  import('../../surfaces/career/interview/practice/MockAssessmentRunner').then((module) => ({
    default: module.MockAssessmentRunner,
  })),
);
const PlanProblemAccessDialogHost = lazy(() =>
  import('../../surfaces/learning/learn/plans/PlanProblemAccessDialogHost').then((module) => ({
    default: module.PlanProblemAccessDialogHost,
  })),
);
const PlanRunner = lazy(() =>
  import('../../surfaces/learning/learn/plans/PlanRunner').then((module) => ({
    default: module.PlanRunner,
  })),
);
const PresentationModeHint = lazy(() =>
  import('./PresentationModeHint').then((module) => ({ default: module.PresentationModeHint })),
);

/** Read a pinned animation variant from the share URL, valid only for `itemId`. */
function restoreVariantFromUrl(itemId: string, liveCatalog: Catalog): string | undefined {
  const shared = readShareFromUrl();
  if (!shared || shared.item !== itemId || !shared.animation) return undefined;
  const pluginId = liveCatalog.getItem(itemId)?.pluginId;
  if (!pluginId) return undefined;
  return shared.animation;
}

/**
 * Studio / plans surfaces — PlanProvider lives here so landing never loads it.
 * Keep WorkspaceBody as a child (not a sibling hook site): usePlan must run under
 * this provider. The context object itself lives in planContextStore so Vite HMR
 * of PlanContext.tsx cannot desync provider vs consumer identities.
 */
export function Workspace() {
  return (
    <PlanProvider>
      <WorkspaceBody />
    </PlanProvider>
  );
}

function WorkspaceBody() {
  const runtime = useAppRuntime();
  const liveCatalog = useLiveCatalog();
  const catalogSource = getLiveCatalogSource(runtime);
  const auth = useAuthOptional();
  const { canMark: canSavePersonalization } = usePersonalizationAccess();
  const hasMockAssessment = useMockAssessmentHasSession(
    mockAssessmentAudienceForAuth(auth, canSavePersonalization),
  );
  const { density, tweaks } = useWorkspaceAppearance();
  const {
    present,
    setPresent,
    focusCanvas,
    setFocusCanvas,
    mobileTransportOpen,
    setMobileTransportOpen,
    toggleFocusCanvas,
  } = useWorkspaceChrome();
  const {
    activeItemId,
    activeTrackId,
    activeCategoryId,
    problemFocused,
    mode,
    route,
    canvasVariant,
    backToBrowse,
    goHome,
    openProblem,
  } = useWorkspaceNavigation();
  // The learn study plan is not studio chrome: its tray steals a 256px rail (and
  // covers the status bar on mobile), and PlanRunner's boot sync calls
  // openProblem() for a restored run, navigating the interview console away.
  const isInterviewCanvas =
    canvasVariant === 'interview' && (route === 'interview' || route === 'workspace');
  const narrate = tweaks.narrate;
  const helpOpen = useShortcutsHelpOpen();
  useEffect(() => {
    if (problemFocused || mode === 'visualize' || mode === 'play') {
      void ensureThemeShellCssLoaded();
      void ensureCanvasFlowCssLoaded();
    }
  }, [mode, problemFocused]);
  // Which animation of the active problem is showing (undefined = its default).
  // A deep-link/refresh can pin a specific variant via the share URL; only honor
  // it when it belongs to the item currently opening (avoids leaking a stale pick
  // onto a different problem during navigation).
  const [animationSelection, setAnimationSelection] = useState(() => ({
    itemId: activeItemId,
    animationId: restoreVariantFromUrl(activeItemId, liveCatalog),
  }));
  useEffect(
    () =>
      setAnimationSelection({
        itemId: activeItemId,
        animationId: restoreVariantFromUrl(activeItemId, liveCatalog),
      }),
    [activeItemId, liveCatalog],
  );
  const activeAnimationId =
    animationSelection.itemId === activeItemId ? animationSelection.animationId : undefined;

  // The run slice and the (stable) actions only: completion toggles and saves
  // republish the full plan api several times each and none of it is read here.
  const { isBuilding, isRunning, itemIds, runnerIndex } = usePlanRunState();
  const { prevItem, nextItem } = usePlanActions();

  const learningStateFor = useLearningStateResolver();
  const isCourseItemComplete = useCallback(
    (itemId: string) => {
      const item = liveCatalog.getItem(itemId);
      return item ? learningStateFor(item).completed : false;
    },
    [liveCatalog, learningStateFor],
  );
  useCourseCompletionLatch(
    liveCatalog.courses,
    isCourseItemComplete,
    !isInterviewCanvas && catalogSource === 'api',
  );
  const siblings = useMemo(
    () => getSiblingItems(activeItemId, liveCatalog),
    [activeItemId, liveCatalog],
  );
  const siblingIdx = siblings.findIndex((i) => i.id === activeItemId);

  const navList = isRunning ? itemIds : siblings.map((i) => i.id);
  const navIdx = isRunning ? runnerIndex : siblingIdx;
  const hasSiblingNav =
    problemFocused &&
    (mode === 'learn' || mode === 'play') &&
    navList.length >= 2 &&
    navIdx >= 0 &&
    navIdx < navList.length;

  const goNav = (delta: number) => {
    if (isRunning) {
      carryCurrentStage();
      if (delta < 0) prevItem();
      else nextItem();
      return;
    }
    const n = (siblingIdx + delta + siblings.length) % siblings.length;
    const target = siblings[n];
    if (target) {
      carryCurrentStage();
      openProblem(target.id);
    }
  };

  const canPrevNav = hasSiblingNav && (!isRunning || navIdx > 0);
  const canNextNav = hasSiblingNav && (!isRunning || navIdx < navList.length - 1);
  // Presentation / focus-canvas are opt-in for focused lessons/problems and canvas
  // modes — not hub browse (My Learn, gallery, plans).
  const canEnterPresent =
    !isInterviewCanvas && (problemFocused || mode === 'visualize' || mode === 'play');

  useEffect(() => {
    if (!canEnterPresent) {
      if (present) setPresent(false);
      if (focusCanvas) setFocusCanvas(false);
    }
  }, [present, focusCanvas, canEnterPresent, setPresent, setFocusCanvas]);

  // The transport BARS already render read-only when a host/instructor drives
  // playback — the keyboard did not, so Space and the arrows still scrubbed and
  // the lock was decoration. Same derivation as Transport/TransportBarCore.
  return (
    <div
      data-density={density}
      data-present={present ? 'true' : 'false'}
      data-surface="workspace"
      aria-label="LinearBits workspace"
      className={cn(
        'shell-workspace relative isolate flex h-full w-full overflow-clip bg-bg',
        present && 'shell-workspace--present',
        !tweaks.animate && '[&_*]:!transition-none [&_*]:!animate-none',
      )}
    >
      <div aria-hidden className="app-hero-glow app-hero-glow--faint -z-10" />
      <div className="shell-workspace__main relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
        {!isInterviewCanvas && (
          <ErrorBoundary label="Plan runner" fallback={null}>
            <Suspense fallback={null}>
              <PlanRunner />
            </Suspense>
          </ErrorBoundary>
        )}
        {hasMockAssessment && (
          <ErrorBoundary label="Mock assessment runner" fallback={null}>
            <Suspense fallback={null}>
              <MockAssessmentRunner />
            </Suspense>
          </ErrorBoundary>
        )}

        {/* overflow-clip (not hidden): the stage is never a scroll surface, and
            clip makes focus/scrollIntoView unable to scroll-jack it sideways
            when a descendant (tooltip, popover) pokes past the edge. */}
        <WorkspaceRuntimeStage
          activeItemId={activeItemId}
          activeAnimationId={activeAnimationId}
          problemFocused={problemFocused}
          mode={mode}
          activeTrackId={activeTrackId}
          activeCategoryId={activeCategoryId}
          present={present}
          setPresent={setPresent}
          toggleFocusCanvas={toggleFocusCanvas}
          canEnterPresent={canEnterPresent}
          boardOwnsKeys={isInterviewCanvas}
          hasSiblingNav={hasSiblingNav}
          canPrevNav={canPrevNav}
          canNextNav={canNextNav}
          onPrevProblem={() => goNav(-1)}
          onNextProblem={() => goNav(1)}
          narrate={narrate}
          sound={tweaks.sound}
          helpOpen={helpOpen}
          backToBrowse={backToBrowse}
          goHome={goHome}
          onSelectAnimation={(animationId) =>
            setAnimationSelection({ itemId: activeItemId, animationId })
          }
        />
      </div>

      {isBuilding && !isInterviewCanvas && (
        <ErrorBoundary label="Plan tray" fallback={null}>
          <Suspense fallback={null}>
            <PlanTray />
          </Suspense>
        </ErrorBoundary>
      )}

      {present && canEnterPresent && (
        <ErrorBoundary label="Presentation mode hint" fallback={null}>
          <Suspense fallback={null}>
            <PresentationModeHint />
          </Suspense>
        </ErrorBoundary>
      )}

      {mobileTransportOpen && (
        <ErrorBoundary label="Mobile transport controls" fallback={null}>
          <Suspense fallback={null}>
            <MobileTransportSheet
              open={mobileTransportOpen}
              onClose={() => setMobileTransportOpen(false)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      <ErrorBoundary label="Plan access dialog" fallback={null}>
        <Suspense fallback={null}>
          <PlanProblemAccessDialogHost />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

/**
 * Fallback item used only when `/interview` (where `boardOwnsKeys && !problemFocused`)
 * mounts before the problem catalog has populated `catalog.items[0]`.
 * `ModeRouter` routes `!problemFocused && mode === 'visualize'` directly to
 * `<InterviewBoardStage />`, which never reads `props.item`.
 */
const INTERVIEW_STAGE_FALLBACK_ITEM: Item = {
  id: 'interview-board-stage',
  kind: 'problem',
  title: 'Collaboration board',
  summary: '',
  status: 'todo',
  estimatedMinutes: 0,
  prereqs: [],
  courseId: 'interview',
  topicId: 'interview',
  curriculumRole: 'practice',
  requiredForCompletion: false,
  skillIds: [],
  learningObjectives: [],
  contentVersion: '1',
  tags: [],
};

/** Owns playback so PlanRunner / tray / presentation chrome do not re-render on every frame. */
function WorkspaceRuntimeStage({
  activeItemId,
  activeAnimationId,
  problemFocused,
  mode,
  activeTrackId,
  activeCategoryId,
  present,
  setPresent,
  toggleFocusCanvas,
  canEnterPresent,
  boardOwnsKeys,
  hasSiblingNav,
  canPrevNav,
  canNextNav,
  onPrevProblem,
  onNextProblem,
  narrate,
  sound,
  helpOpen,
  backToBrowse,
  goHome,
  onSelectAnimation,
}: {
  activeItemId: string;
  activeAnimationId: string | undefined;
  problemFocused: boolean;
  mode: ReturnType<typeof useWorkspaceNavigation>['mode'];
  activeTrackId: ReturnType<typeof useWorkspaceNavigation>['activeTrackId'];
  activeCategoryId: ReturnType<typeof useWorkspaceNavigation>['activeCategoryId'];
  present: boolean;
  setPresent: (value: boolean) => void;
  toggleFocusCanvas: () => void;
  canEnterPresent: boolean;
  /** The interview board handles its own keys (only the palette stays global). */
  boardOwnsKeys: boolean;
  hasSiblingNav: boolean;
  canPrevNav: boolean;
  canNextNav: boolean;
  onPrevProblem: () => void;
  onNextProblem: () => void;
  narrate: boolean;
  sound: boolean;
  helpOpen: boolean;
  backToBrowse: () => void;
  goHome: () => void;
  onSelectAnimation: (animationId: string) => void;
}) {
  const {
    item,
    plugin,
    pluginLoading,
    inputId,
    customInput,
    setCustomInput,
    selectInput,
    frames,
    runtimeError,
    player,
    frame,
  } = useWorkspaceRuntime(activeItemId, activeAnimationId, problemFocused);

  const collabForPlayback = useCanvasCollabOptional();
  const playbackReadOnly =
    isClassroomModeEnabled({
      hasHost: !!collabForPlayback?.isHost || !!collabForPlayback?.isCollaborating,
      isCollaborating: !!collabForPlayback?.isCollaborating,
    }) &&
    isPlaybackReadOnly(
      prefsFromCollabRuntime({
        isHost: !!collabForPlayback?.isHost,
        hostFollow: !!collabForPlayback?.session?.interviewRuntime?.hostFollow,
        hostFrameFollow: !!collabForPlayback?.session?.interviewRuntime?.hostFrameFollow,
      }),
    );

  useWorkspaceKeyboard({
    mode,
    present,
    setPresent,
    player,
    helpOpen,
    paletteOpen: false,
    setHelpOpen: setShortcutsHelpOpen,
    setPaletteOpen: (v) => {
      const next = typeof v === 'function' ? v(false) : v;
      if (next) openGlobalSearch();
    },
    toggleFocusCanvas,
    canEnterPresent,
    // The interview board owns F, C, ?, arrows and Space.
    boardOwnsKeys,
    playbackReadOnly,
    hasSiblingNav,
    hasPrevProblemNav: canPrevNav,
    hasNextProblemNav: canNextNav,
    ...(canPrevNav ? { onPrevProblem } : {}),
    ...(canNextNav ? { onNextProblem } : {}),
  });

  useNarration(narrate, frame?.move.caption);
  useSoundCues(sound, frame);

  // The canvas places its own switcher in its header.
  const variantSwitcher =
    problemFocused && item?.pluginId && mode === 'play' ? (
      <Suspense fallback={null}>
        <VariantSwitcher
          problemId={problemContentIdForItem(item) ?? item.pluginId}
          itemId={item.id}
          activeId={activeAnimationId ?? item.pluginId}
          onSelect={onSelectAnimation}
        />
      </Suspense>
    ) : null;

  const animationVariantValue = useMemo(
    () => ({
      activeAnimationId,
      onSelectAnimation,
    }),
    [activeAnimationId, onSelectAnimation],
  );

  const effectiveItem =
    item ?? (boardOwnsKeys && !problemFocused ? INTERVIEW_STAGE_FALLBACK_ITEM : undefined);

  return (
    <AnimationVariantContext.Provider value={animationVariantValue}>
      <div className="shell-workspace__stage relative min-h-0 flex-1 overflow-clip">
        {variantSwitcher ? (
          <div className="pointer-events-none absolute right-3 top-3 z-20">{variantSwitcher}</div>
        ) : null}
        {effectiveItem ? (
          <ModeRouter
            activeTrackId={activeTrackId}
            activeCategoryId={activeCategoryId}
            problemFocused={problemFocused}
            mode={mode}
            pluginLoading={pluginLoading}
            plugin={plugin}
            item={effectiveItem}
            inputId={inputId}
            selectInput={selectInput}
            customInput={customInput}
            setCustomInput={setCustomInput}
            frames={frames}
            runtimeError={runtimeError}
            player={player}
            frame={frame}
            backToBrowse={backToBrowse}
            goHome={goHome}
          />
        ) : (
          <WorkspaceLoadingFallback
            title={problemFocused ? 'the requested content' : 'the library'}
          />
        )}
      </div>
    </AnimationVariantContext.Provider>
  );
}
