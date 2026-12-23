/**
 * Board Mode Dock — The unified bottom dock for private/facilitator forms.
 *
 * Never-shared forms leave the canvas and live here:
 * - Interview mode: candidate and role setup, interview plan, start / launch and room access,
 *   private interviewer notes, résumé analysis, question bank, scorecard, coverage, recap / debrief, timeline.
 * - Retrospective mode: the Retro Board tool's blind-write / reveal, phases, dot-vote tally and
 *   action items, copied as markdown or put on the board as cards (the tool's own cards, not
 *   the canvas's), and a stage timer.
 * - Study mode: session notes.
 * - Workshop & Freeform: no dock pinned.
 *
 * The timer and notes panels render the Session Toolkit tools themselves, so they share
 * state with the board's tool rail.
 *
 * Visible only while that mode is active, only to the host / interviewer.
 * Hidden for candidates, audience view, and screen-share safe.
 * The open panel, collapsed state and height persist locally per mode. The
 * panels and their grouping come from the mode registry. While shown, the dock
 * reserves its bar's height along the board's foot (`--board-footer-reserve`)
 * so the pin tray, page tabs and outline sit above it.
 */
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { EyeIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { PanelCalibration } from '../toolkit/calibration/PanelCalibration';
import { useToolkitRoomOptional } from '../toolkit/toolkitStore';
import { type ToolkitToolId } from '../toolkit/toolkitCatalog';
import { useFeatureEnabled, useConsoleConfig } from '../console/consoleConfig';
import { recommendationLabel } from '../console/interviewDomain';
import { getRubricTemplate } from '../console/logic/rubricTemplates';
import { scoreRubric } from '../console/logic/scoreRubric';
import { useStudioSessionActions, useStudioSessionData } from '../console/StudioSessionProvider';
import { useStudioField } from '../console/studioStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { IdeaInterviewPanel, loadIdeaInterviewBodies } from './ideaInterviewPanelLoader';
import {
  interviewPanel,
  interviewPanelForKind,
  publishDockPanels,
  requestInterviewPanel,
  REVEAL_INTERVIEW_PANEL_EVENT,
  type InterviewPanelId,
} from './ideaInterviewPanels';
import { useBoardShareView } from './boardShareView';
import { useBoardViewer } from './ideaBoardViewer';
import { type BoardModeDefinition, type BoardModeId, type DockTabSpec } from './boardModeRegistry';
import { BoardModeMenu } from './BoardModeControl';
import { BoardModeDockBar } from './BoardModeDockBar';
import type { BoardView } from './BoardViewSwitch';
import { whenIdle } from './whenIdle';
import { RetroExportTab, RetroRevealTab, RetroTallyTab } from './BoardModeDockRetroTabs';
import {
  clampDockHeight,
  DOCK_MAX_H,
  DOCK_MIN_H,
  dockCollapsedKey,
  dockHeightKey,
  dockTabKey,
  readStoredDockCollapsed,
  readStoredDockHeight,
  readStoredDockTab,
  storeDockPref,
} from './boardModeDockStorage';
import './pinned-tools.css';

const MIN_DOCK_H = DOCK_MIN_H;
const MAX_DOCK_H = DOCK_MAX_H;
/** The console bar's lift off the board's foot (`.pinned-dock--floating` bottom). */
const DOCK_BAR_OFFSET = 16;
/** Clear space between the bar and the board above it. */
const DOCK_BAR_GAP = 8;

const clampHeight = clampDockHeight;
const heightKey = dockHeightKey;
const collapsedKey = dockCollapsedKey;
const tabKey = dockTabKey;
const readStoredHeight = readStoredDockHeight;
const readStoredTab = readStoredDockTab;
const readStoredCollapsed = readStoredDockCollapsed;
const store = storeDockPref;

// The board's tool rail has already loaded it; a dock that never opens these tabs skips it.
const ToolkitToolView = lazy(() =>
  import('../toolkit/ToolkitToolView').then((m) => ({ default: m.ToolkitToolView })),
);

function DockToolTab({ tool }: { tool: ToolkitToolId }) {
  return (
    <div className="h-full p-4">
      <Suspense fallback={null}>
        <ToolkitToolView tool={tool} inCard />
      </Suspense>
    </div>
  );
}

// ---------------------------------------------------------------------------
// BoardModeDock Component
// ---------------------------------------------------------------------------

export interface BoardModeDockProps {
  mode: BoardModeDefinition;
  boardView?: BoardView | undefined;
  hidden?: boolean | undefined;
  onSelectMode?: ((nextMode: BoardModeId) => void) | undefined;
}

export const BoardModeDock = memo(function BoardModeDock({
  mode,
  boardView = 'ideas',
  hidden = false,
  onSelectMode,
}: BoardModeDockProps) {
  const collab = useCanvasCollabOptional();
  const isLive = collab?.session.kind === 'interview' && collab.isCollaborating;

  // The registry owns which tabs a mode pins, in what order.
  const tabs = mode.dockTabSpecs;

  const [activeTabId, setActiveTabId] = useState<string>(() => readStoredTab(mode.id, tabs));
  const [minimized, setMinimized] = useState<boolean>(() => readStoredCollapsed(mode.id));
  const [modeMenuOpen, setModeMenuOpen] = useState<boolean>(false);
  const [panelsMenuOpen, setPanelsMenuOpen] = useState<boolean>(false);
  const [height, setHeight] = useState<number>(() => readStoredHeight(mode.id));
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const asideRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const modeButtonRef = useRef<HTMLButtonElement>(null);

  // A mode change restores that mode's own tab, collapsed state and height
  // during render, so the other mode's panel never mounts (or loads) first.
  const [shownModeId, setShownModeId] = useState(mode.id);
  if (shownModeId !== mode.id) {
    setShownModeId(mode.id);
    setActiveTabId(readStoredTab(mode.id, tabs));
    setMinimized(readStoredCollapsed(mode.id));
    setHeight(readStoredHeight(mode.id));
    setModeMenuOpen(false);
    setPanelsMenuOpen(false);
  }

  const selectTab = useCallback(
    (tabId: string) => {
      setActiveTabId(tabId);
      store(tabKey(mode.id), tabId);
    },
    [mode.id],
  );
  const setCollapsed = useCallback(
    (next: boolean) => {
      setMinimized(next);
      store(collapsedKey(mode.id), String(next));
    },
    [mode.id],
  );

  // Interview panels asked for elsewhere (a card, the prep flow) open here in
  // Interview mode; another mode's tab that shares an id is not that panel.
  const revealRef = useRef<(panel: string | undefined) => void>(() => {});
  revealRef.current = (panel) => {
    if (!panel || mode.id !== 'interview' || !tabs.some((tab) => tab.id === panel)) return;
    selectTab(panel);
    setCollapsed(false);
  };
  useEffect(() => {
    const handleReveal = (event: Event) => {
      const custom = event as CustomEvent<{ panel?: InterviewPanelId; add?: boolean }>;
      revealRef.current(custom.detail?.panel);
    };
    const handleFocusPrep = (event: Event) => {
      const custom = event as CustomEvent<{ kind?: string }>;
      revealRef.current(interviewPanelForKind(custom.detail?.kind) ?? undefined);
    };

    window.addEventListener(REVEAL_INTERVIEW_PANEL_EVENT, handleReveal);
    window.addEventListener('studio-focus-prep', handleFocusPrep);
    return () => {
      window.removeEventListener(REVEAL_INTERVIEW_PANEL_EVENT, handleReveal);
      window.removeEventListener('studio-focus-prep', handleFocusPrep);
    };
  }, []);

  const liveHeight = dragHeight ?? height;

  const { audiencePreview, screenSafe } = useBoardShareView();
  const viewer = useBoardViewer();
  const isCandidate = viewer.role === 'guest';

  const [isPresenting, setIsPresenting] = useState<boolean>(() =>
    typeof document !== 'undefined' ? 'boardPresenting' in document.documentElement.dataset : false,
  );
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(() => {
      setIsPresenting('boardPresenting' in document.documentElement.dataset);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-board-presenting'],
    });
    return () => observer.disconnect();
  }, []);

  // Determine visibility:
  // Must have dock support, must not be hidden (candidate, audience, screen-safe, presenting),
  // and must have at least one tab.
  const hasTabs = tabs.length > 0;
  const isVisible =
    !hidden &&
    !isCandidate &&
    !audiencePreview &&
    !screenSafe &&
    !isPresenting &&
    mode.hasDock &&
    hasTabs &&
    boardView !== 'tools';
  // The interview forms load on first open; warm them once the board is quiet.
  const runtime = useAppRuntime();
  const warmForms = isVisible && mode.id === 'interview';
  useEffect(
    () => (warmForms ? whenIdle(() => void loadIdeaInterviewBodies(runtime)) : undefined),
    [runtime, warmForms],
  );

  // The interview panels are the studio session's once the host's gate opens
  // (`hostPanel.tsx`): the live interview's host, or its debrief after the room
  // closed. From then on the toolkit's own Scorecard and Question bank open
  // here instead, so nothing scored on the rail misses the debrief.
  const debriefMode = useStudioField('debriefMode');
  const practiceMode = useStudioField('practiceMode');
  const { sessionId } = useStudioSessionActions();
  const studioBacked =
    !!collab &&
    collab.session.boardPurpose !== 'study' &&
    ((collab.isCollaborating && collab.isHost && collab.session.kind === 'interview') ||
      (debriefMode && !collab.isCollaborating && (sessionId != null || practiceMode)));
  const servesPanels = studioBacked && mode.id === 'interview' && !hidden && !isCandidate;
  useEffect(() => {
    publishDockPanels(
      servesPanels ? tabs.flatMap((tab) => interviewPanel(tab.id)?.id ?? []) : [],
      runtime,
    );
  }, [runtime, servesPanels, tabs]);
  useEffect(() => () => publishDockPanels([], runtime), [runtime]);

  const clusters = useMemo(() => {
    if (mode.clusters && mode.clusters.length > 0) return mode.clusters;
    return [{ id: 'default', label: mode.label, tabIds: tabs.map((t) => t.id) }];
  }, [mode, tabs]);

  // The bar's footprint is board the cards cannot use: reserve it on the frame
  // (like the question cue strip) so the board's own bottom chrome sits above it.
  useLayoutEffect(() => {
    const bar = barRef.current;
    const host = asideRef.current?.parentElement ?? null;
    if (!isVisible || !bar || !host) return;
    const update = () =>
      host.style.setProperty(
        '--board-footer-reserve',
        `${Math.ceil(bar.offsetHeight) + DOCK_BAR_OFFSET + DOCK_BAR_GAP}px`,
      );
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(bar);
    return () => {
      observer?.disconnect();
      host.style.removeProperty('--board-footer-reserve');
    };
  }, [isVisible]);

  // A drag in progress ends without saving when the dock goes or changes mode.
  const endDragRef = useRef<(() => void) | null>(null);
  useEffect(() => () => endDragRef.current?.(), [mode.id, isVisible]);

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    endDragRef.current?.();
    const startY = event.clientY;
    const startH = height;
    let last = startH;

    let frame = 0;
    const onMove = (ev: PointerEvent) => {
      last = clampHeight(startH + (startY - ev.clientY));
      if (!frame) {
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          setDragHeight(last);
        });
      }
    };

    const stop = () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      endDragRef.current = null;
      setDragHeight(null);
    };
    function onUp() {
      stop();
      setHeight(last);
      store(heightKey(mode.id), String(last));
    }

    endDragRef.current = stop;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const resizeByKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 80 : 20;
    const delta =
      event.key === 'ArrowUp'
        ? step
        : event.key === 'ArrowDown'
          ? -step
          : event.key === 'End'
            ? MAX_DOCK_H
            : event.key === 'Home'
              ? -MAX_DOCK_H
              : 0;
    if (!delta) return;
    event.preventDefault();
    const next = clampHeight(height + delta);
    setHeight(next);
    store(heightKey(mode.id), String(next));
  };

  if (!isVisible) {
    return <aside hidden aria-hidden="true" />;
  }

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const isResizing = dragHeight !== null;

  return (
    <aside
      ref={asideRef}
      data-mode={mode.id}
      role="complementary"
      aria-label={`${mode.label} facilitator dock`}
      data-minimized={minimized || undefined}
      className={cn(
        'pinned-dock pinned-dock--floating',
        minimized && 'is-minimized',
        isResizing && 'is-resizing',
      )}
    >
      {/* Floating Popover Panel for the Active Form Body (One by One) */}
      {!minimized && activeTab && (
        <div
          className="pinned-dock__popover-panel"
          style={{ ['--dock-popover-h' as string]: `${liveHeight}px` }}
        >
          {/* Resize handle */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize dock panel"
            aria-valuemin={MIN_DOCK_H}
            aria-valuemax={MAX_DOCK_H}
            aria-valuenow={liveHeight}
            tabIndex={0}
            className="pinned-dock__resize cursor-ns-resize"
            onPointerDown={startResize}
            onKeyDown={resizeByKey}
          />

          {/* Header */}
          <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5 bg-panel">
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 font-semibold text-text text-sm">
                <activeTab.icon size={15} className="text-accent" />
                {activeTab.label}
              </span>
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold text-accent border border-accent/25 uppercase tracking-wide">
                {mode.label}
              </span>
              {mode.id === 'interview' && (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => {
                    requestInterviewPanel(activeTab.id as InterviewPanelId, { add: true });
                  }}
                  className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[length:var(--fs-tight)] font-medium bg-accent/15 hover:bg-accent/25 text-accent border border-accent/30 transition-colors shadow-xs"
                  title="Reveal or add this tool card to the canvas"
                >
                  <EyeIcon size={12} />
                  <span>Reveal on canvas</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setCollapsed(true)}
                className="ml-2 rounded-md p-1 text-text-3 hover:text-text hover:bg-surface-2"
                aria-label="Close panel"
                title="Close panel"
              >
                <XIcon size={15} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto bg-panel2/30">
            {mode.id === 'interview' ? (
              <InterviewTabBody
                tab={activeTab}
                isLive={isLive}
                calibration={servesPanels && activeTab.id === 'scorecard'}
              />
            ) : mode.id === 'retro' ? (
              <RetroTabBody tabId={activeTab.id} />
            ) : mode.id === 'study' ? (
              <DockToolTab tool="notes" />
            ) : null}
          </div>
        </div>
      )}

      <BoardModeDockBar
        mode={mode}
        tabs={tabs}
        activeTab={activeTab}
        activeTabId={activeTabId}
        clusters={clusters}
        minimized={minimized}
        hasModeSwitcher={!!onSelectMode}
        modeMenuOpen={modeMenuOpen}
        panelsMenuOpen={panelsMenuOpen}
        barRef={barRef}
        modeButtonRef={modeButtonRef}
        onToggleModeMenu={() => setModeMenuOpen((open) => !open)}
        onSetPanelsMenuOpen={setPanelsMenuOpen}
        onSelectTab={selectTab}
        onSetCollapsed={setCollapsed}
      />
      {/* Menus open above the bar. */}
      {onSelectMode ? (
        <BoardModeMenu
          open={modeMenuOpen}
          onClose={() => setModeMenuOpen(false)}
          current={mode.id}
          onSelect={onSelectMode}
          anchorRef={modeButtonRef}
          placement="above"
        />
      ) : null}
    </aside>
  );
});

/**
 * Panel calibration for the studio's scorecard: on an interview's board the
 * dock serves the scorecard, so the interviewer submits its rollup (and, as
 * facilitator, reveals the panel's spread) here.
 */
function StudioPanelCalibration() {
  const { rubric, recommendation } = useStudioSessionData();
  const config = useConsoleConfig();
  const templatesEnabled = useFeatureEnabled('scorecardTemplates');
  // A toolkit store is mounted on the board stage; without one there is no panel to calibrate with.
  const toolkit = useToolkitRoomOptional();
  if (!toolkit) return null;
  const template = templatesEnabled ? getRubricTemplate(config.rubricTemplateId) : null;
  const score = scoreRubric(rubric, template);
  return (
    <div className="px-4 pb-4">
      <PanelCalibration
        pct={score.percent}
        label={recommendationLabel(recommendation || score.recommendation) || 'Scored'}
        templateId={config.rubricTemplateId}
        canSubmit={score.scoredCount > 0}
      />
    </div>
  );
}

function InterviewTabBody({
  tab,
  isLive,
  calibration,
}: {
  tab: DockTabSpec;
  isLive: boolean;
  /** Show panel calibration under the body (the studio's scorecard). */
  calibration: boolean;
}) {
  const bodyKind =
    tab.id === 'launch' && isLive ? 'interview-room' : (tab.bodyKind ?? 'prep-brief');
  const loading = (
    <div className="flex h-32 items-center justify-center text-xs text-text-3">
      Loading {tab.label}…
    </div>
  );
  return (
    <Suspense fallback={loading}>
      <div className={calibration ? 'p-4' : 'h-full p-4'}>
        <IdeaInterviewPanel
          kind={bodyKind}
          fallback={loading}
          missing={
            <div className="flex h-32 items-center justify-center text-xs text-text-3">
              Form body for “{tab.label}” unavailable.
            </div>
          }
        />
      </div>
      {calibration ? <StudioPanelCalibration /> : null}
    </Suspense>
  );
}

function RetroTabBody({ tabId }: { tabId: string }) {
  switch (tabId) {
    case 'reveal':
      return <RetroRevealTab />;
    case 'tally':
      return <RetroTallyTab />;
    case 'export':
      return <RetroExportTab />;
    case 'timer':
      return <DockToolTab tool="timer" />;
    default:
      return <RetroRevealTab />;
  }
}
