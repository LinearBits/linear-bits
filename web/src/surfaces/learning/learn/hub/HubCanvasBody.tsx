import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
} from 'react';
import { cn } from '@/lib/utils/cn';
import { ArrowLeft } from 'lucide-react';
import {
  RuntimeErrorFallback,
  WorkspaceLoadingFallback,
} from '@/shell/workspace/RuntimeErrorFallback';
import {
  checkpointSurfaceImport,
  lessonSurfaceImport,
  prefetchStudioItem,
  studioProblemBookImport,
  studioProblemCanvasImport,
} from '@/surfaces/learning/learn/studio/prefetchStudioSurfaces';
import { RouteFallback, routeFallbackVariantForItem } from '@/shell/RouteFallback';
import { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
import { useNeighborPrefetch } from '@/surfaces/learning/learn/studio/prefetchStudioNeighbors';
import {
  canonicalStudioStage,
  seedStudioStage,
  writeStudioStageShare,
} from '@/surfaces/learning/learn/studio/canvas/studioProblemCanvasModel';
import {
  registerStudioStageNav,
  unregisterStudioStageNav,
} from '@/surfaces/learning/learn/studio/studioStageNav';
import { releaseStudioSpineApi, setStudioSpineApi } from '@/store/study/studioSpineStore';
import { studioSpineIds } from '@/lib/canvas/studioTabs';
import { getProblemSourceAvailability } from '@/lib/run/problemSourceAvailability';
import { prefetchLearnDashboard, prefetchPlansSurface } from '@/shell/prefetchHubChunks';
import { markLearnPluginReady } from '@/lib/performance/learnLoadTiming';
import {
  CatalogItemGate,
  PracticeAccessContext,
  useCatalogItemAccess,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import type { Item } from '@/content';
import type { Frame, Player, ProblemPlugin } from '@/core';
import { useHubCanvasBody } from './HubCanvasContext';
import type { HubPageId } from '@/lib/chrome/hubPages';

// Lazy so problem/lesson deep links do not download the dashboard. Cold /learn
// still gets it in parallel: the route HTML modulepreloads it and
// prefetchLearnBoot warms the same memoized promise.
const LearnDashboard = lazy(() =>
  prefetchLearnDashboard().then((module) => ({ default: module.LearnDashboard })),
);
const PlansSurface = lazy(() =>
  prefetchPlansSurface().then((module) => ({ default: module.PlansSurface })),
);
const StudioGallery = lazy(() =>
  import('../studio/browser/StudioBrowser').then((module) => ({
    default: module.StudioGallery,
  })),
);
const LessonSurface = lazy(() =>
  lessonSurfaceImport().then((module) => ({ default: module.LessonSurface })),
);
const CheckpointSurface = lazy(() =>
  checkpointSurfaceImport().then((module) => ({
    default: module.CheckpointSurface,
  })),
);
const StudioProblemCanvas = lazy(() =>
  studioProblemCanvasImport().then((module) => ({ default: module.StudioProblemCanvas })),
);
const StudioProblemBook = lazy(() =>
  studioProblemBookImport().then((module) => ({ default: module.StudioProblemBook })),
);
// Same chunk as the book: the one CodeStudio + Recall Dojo state the book and
// the Run canvas above it share (see StudioProblemProviders).
const StudioProblemProviders = lazy(() =>
  studioProblemBookImport().then((module) => ({ default: module.StudioProblemProviders })),
);

const NO_BRIEF_INPUTS = [] as const;

/** Starts the statement and brief shards while the book chunk streams; paints nothing. */
function ProblemBriefWarmup({ item }: { item: Item }) {
  useProblemBrief(item, NO_BRIEF_INPUTS);
  return null;
}

/** The book's own skeleton while its chunk streams. */
function ProblemBookPending({ item }: { item: Item }) {
  return (
    <div
      className="problem-columns-pending h-full min-h-0"
      data-testid="problem-columns-pending"
      aria-busy="true"
    >
      <h1 className="sr-only">{item.title}</h1>
      <ProblemBriefWarmup item={item} />
      <RouteFallback variant="studio" label={`Opening ${item.title}`} />
    </div>
  );
}

/**
 * Two-column Understand page. Stays mounted for the life of Understand.
 * While its chunk streams it shows the route loader's book skeleton, so the
 * spread fills in place rather than flashing a plain statement page first.
 */
function ProblemBookStage({
  item,
  plugin,
  inputId,
  setInputId,
  customInput,
  setCustomInput,
}: {
  item: Item;
  plugin?: ProblemPlugin<unknown, unknown> | null | undefined;
  inputId: string;
  setInputId: (id: string) => void;
  customInput: unknown;
  setCustomInput: (value: unknown) => void;
}) {
  return (
    <Suspense fallback={<ProblemBookPending item={item} />}>
      <StudioProblemBook
        item={item}
        plugin={plugin}
        inputId={inputId}
        setInputId={setInputId}
        customInput={customInput}
        setCustomInput={setCustomInput}
      />
    </Suspense>
  );
}

/** Checkpoints remain behind the same hard item wall as every other surface. */
export function CheckpointBranch({ item }: { item: Item }) {
  const access = useCatalogItemAccess(item.id);
  if (access.state === 'locked') {
    return (
      <PracticeAccessContext.Provider value={access}>
        <div className="mx-auto flex w-full max-w-lg px-4 py-10">
          <LockedDrillStage
            drill="This checkpoint"
            shape="quiz"
            className="min-h-[18rem] rounded-2xl border border-edge"
            noticeClassName="w-full max-w-sm"
          />
        </div>
      </PracticeAccessContext.Provider>
    );
  }
  // Entitlements still settling. Hold the loading state rather than fall
  // through: a checkpoint is server-graded and mints a certificate, so letting
  // one start during the resolve window is not a flash, it is an attempt.
  if (access.state === 'resolving') {
    return <WorkspaceLoadingFallback title={item.title} variant="checkpoint" />;
  }
  return (
    <Suspense fallback={<WorkspaceLoadingFallback title={item.title} variant="checkpoint" />}>
      <CheckpointSurface key={item.id} item={item} />
    </Suspense>
  );
}

const EMPTY_COMPLETED = new Set<string>();

/**
 * Understand stays on one book. The studio canvas is a second copy of that
 * spread, so it mounts only after the learner leaves Understand (or opens a
 * link that already names another stage). Swapping it in on open remounted the
 * statement and read as a second refresh.
 */
function ProblemHubStage({
  item,
  plugin,
  frame,
  frames,
  player,
  inputId,
  setInputId,
  customInput,
  setCustomInput,
  runtimeError,
  problemReady,
  backToBrowse,
}: {
  item: Item;
  plugin: ProblemPlugin<any, any> | null | undefined;
  frame: Frame<any> | undefined;
  frames: Frame<any>[];
  player: Player;
  inputId: string;
  setInputId: (id: string) => void;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  runtimeError: string | null;
  problemReady: boolean;
  backToBrowse: () => void;
}) {
  const [leaveOverview, setLeaveOverview] = useState(() => seedStudioStage() !== 'overview');
  const [requestedStage, setRequestedStage] = useState<string | null>(null);
  const [canvasLayoutItemId, setCanvasLayoutItemId] = useState<string | null>(null);
  const canvasLaidOut = canvasLayoutItemId === item.id;
  const markCanvasLaidOut = useCallback(() => {
    setCanvasLayoutItemId(item.id);
  }, [item.id]);
  const handleStageChange = useCallback((stage: string) => {
    if (canonicalStudioStage(stage) !== 'overview') return;
    setLeaveOverview(false);
    setRequestedStage(null);
    setCanvasLayoutItemId(null);
  }, []);

  useLayoutEffect(() => {
    const seeded = seedStudioStage();
    setLeaveOverview(seeded !== 'overview');
    setRequestedStage(null);
  }, [item.id]);

  // The book can ask for Run before the canvas exists (type-along, ↑ / ↓).
  // Release only this registration so the canvas can take the spine over
  // without the book's cleanup erasing it.
  useLayoutEffect(() => {
    if (leaveOverview) return;
    const sourceId = item.pluginId?.trim() || item.id;
    const presentNodeIds = studioSpineIds({
      hasSource: getProblemSourceAvailability(sourceId) !== 'unavailable',
      hasPieces: false,
    });
    const openStage = (stage: string) => {
      const next = canonicalStudioStage(stage);
      if (next === 'overview' || !presentNodeIds.has(next)) return;
      writeStudioStageShare(next);
      setCanvasLayoutItemId(null);
      setRequestedStage(next);
      setLeaveOverview(true);
    };
    setStudioSpineApi({
      presentNodeIds,
      activeNodeId: 'overview',
      completedNodeIds: EMPTY_COMPLETED,
      onSelect: openStage,
    });
    registerStudioStageNav(openStage);
    return () => {
      releaseStudioSpineApi(openStage);
      unregisterStudioStageNav(openStage);
    };
  }, [item.id, item.pluginId, leaveOverview]);

  const showCanvas = Boolean(leaveOverview && problemReady && plugin && frame && !runtimeError);
  // Keep the book mounted while Run is up so coming back does not rebuild it.
  const canvasCovering = showCanvas && canvasLaidOut;
  const bookRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  // aria-hidden waits until focus has left. Setting it in the same commit as
  // the cover leaves the Run button focused inside that ancestor, which the
  // browser blocks.
  const [bookConcealed, setBookConcealed] = useState(false);
  const bookHeldFocus = useRef(false);
  const rememberBookFocus = useCallback(() => {
    bookHeldFocus.current = true;
  }, []);
  const releaseBookFocus = useCallback((event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    // Hiding the book clears focus with no destination. Keep the flag so the
    // canvas can take it.
    if (next == null) return;
    bookHeldFocus.current = false;
  }, []);

  useLayoutEffect(() => {
    if (!canvasCovering) {
      setBookConcealed(false);
      return;
    }
    const book = bookRef.current;
    const active = document.activeElement;
    const inside = Boolean(book && active instanceof Node && book.contains(active));
    if (inside || bookHeldFocus.current) {
      const canvas = canvasRef.current;
      if (canvas && !(active instanceof Node && canvas.contains(active))) {
        canvas.focus({ preventScroll: true });
      } else if (inside && active instanceof HTMLElement) {
        active.blur();
      }
      bookHeldFocus.current = false;
    }
    const now = document.activeElement;
    const stillInside = Boolean(book && now instanceof Node && book.contains(now));
    setBookConcealed(!stillInside);
  }, [canvasCovering]);

  return (
    // preserveWhileResolving keeps this book mounted when the entitlement
    // check finishes. A separate fallback would mount it twice.
    <CatalogItemGate item={item} preserveWhileResolving>
      <div
        className={
          runtimeError ? 'flex h-full min-h-0 flex-1 flex-col' : 'relative h-full min-h-0 flex-1'
        }
      >
        {/* One CodeStudio + Recall Dojo state for the book and the Run canvas
            above it: each used to hold its own, so a method picked in Run was
            not the one Understand showed (and could erase the saved pick). */}
        <Suspense
          fallback={
            <div className={runtimeError ? 'min-h-0 flex-1' : 'absolute inset-0 min-h-0'}>
              <ProblemBookPending item={item} />
            </div>
          }
        >
          <StudioProblemProviders item={item}>
            <div
              key="problem-book"
              ref={bookRef}
              data-testid="problem-book-shell"
              onFocus={rememberBookFocus}
              onBlur={releaseBookFocus}
              className={cn(
                runtimeError ? 'min-h-0 flex-1' : 'absolute inset-0 min-h-0',
                canvasCovering && 'hidden',
              )}
              {...(canvasCovering && bookConcealed ? { inert: true, 'aria-hidden': true } : {})}
            >
              <ProblemBookStage
                item={item}
                plugin={plugin}
                inputId={inputId}
                setInputId={setInputId}
                customInput={customInput}
                setCustomInput={setCustomInput}
              />
            </div>
            {showCanvas && plugin && frame ? (
              <div
                key="problem-canvas"
                ref={canvasRef}
                data-testid="problem-canvas-shell"
                tabIndex={-1}
                className={cn('absolute inset-0 outline-none', !canvasLaidOut && 'invisible')}
                {...(canvasLaidOut ? {} : { 'aria-hidden': true })}
              >
                <Suspense fallback={null}>
                  <StudioProblemCanvas
                    plugin={plugin}
                    item={item}
                    inputId={inputId}
                    setInputId={setInputId}
                    customInput={customInput}
                    setCustomInput={setCustomInput}
                    frames={frames}
                    player={player}
                    frame={frame}
                    embedded
                    onLayoutReady={markCanvasLaidOut}
                    onStageChange={handleStageChange}
                    {...(requestedStage ? { initialStage: requestedStage } : {})}
                  />
                </Suspense>
              </div>
            ) : null}
          </StudioProblemProviders>
        </Suspense>
        {runtimeError ? (
          <RuntimeErrorFallback
            embedded
            runtimeError={runtimeError}
            customInput={customInput}
            setCustomInput={setCustomInput}
            inputId={inputId}
            selectInput={setInputId}
            firstInputId={plugin?.inputs[0]?.id}
            fallbackActionLabel="Back to learning"
            fallbackActionIcon={<ArrowLeft className="h-3.5 w-3.5" />}
            onFallbackAction={backToBrowse}
          />
        ) : null}
      </div>
    </CatalogItemGate>
  );
}

export function HubCanvasBody({ pageId }: { pageId: HubPageId }) {
  const props = useHubCanvasBody();

  const {
    plugin,
    item,
    inputId,
    setInputId,
    customInput,
    setCustomInput,
    frames,
    player,
    frame,
    runtimeError,
    problemFocused,
    backToBrowse,
  } = props;

  const problemReady = problemFocused && !!plugin && !!frame && item.kind === 'problem';
  const neighborPrefetch = useNeighborPrefetch();

  useEffect(() => {
    if (!problemReady) return;
    markLearnPluginReady(item.id);
    neighborPrefetch.problem(item.id);
  }, [problemReady, item.id, neighborPrefetch]);

  // Starts the body beside the lazy surface chunk. After commit, not in the
  // render body: a transition render that never commits (a held pager arrow
  // skipping lessons) must not start a request for a page nobody sees.
  useEffect(() => {
    if (pageId === 'lesson' || pageId === 'quiz' || pageId === 'problem') prefetchStudioItem(item);
  }, [pageId, item]);

  if (pageId === 'dashboard') {
    return (
      <Suspense fallback={<WorkspaceLoadingFallback title="My Learning" variant="dashboard" />}>
        <LearnDashboard />
      </Suspense>
    );
  }
  if (pageId === 'gallery') {
    return (
      <Suspense fallback={<WorkspaceLoadingFallback title="the library" variant="library" />}>
        <StudioGallery />
      </Suspense>
    );
  }
  if (pageId === 'plans') {
    void prefetchPlansSurface();
    return (
      <Suspense fallback={<WorkspaceLoadingFallback title="Practice" variant="plans" />}>
        <PlansSurface />
      </Suspense>
    );
  }
  if (pageId === 'lesson') {
    return (
      <Suspense
        fallback={
          <WorkspaceLoadingFallback
            title={item.title}
            variant={routeFallbackVariantForItem(item)}
          />
        }
      >
        <LessonSurface item={item} />
      </Suspense>
    );
  }
  if (pageId === 'quiz') {
    return (
      <CatalogItemGate item={item}>
        <CheckpointBranch item={item} />
      </CatalogItemGate>
    );
  }
  if (pageId === 'problem') {
    return (
      <ProblemHubStage
        item={item}
        plugin={plugin}
        frame={frame}
        frames={frames}
        player={player}
        inputId={inputId}
        setInputId={setInputId}
        customInput={customInput}
        setCustomInput={setCustomInput}
        runtimeError={runtimeError}
        problemReady={problemReady}
        backToBrowse={backToBrowse}
      />
    );
  }

  const _exhaustive: never = pageId;
  return _exhaustive;
}
