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
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  Trash2Icon,
  VoteIcon,
  XIcon,
} from 'lucide-react';
import { clamp } from '@/lib/utils/clamp';
import { cn } from '@/lib/utils/cn';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { PanelCalibration } from '../toolkit/calibration/PanelCalibration';
import { useToolkitRoomOptional, useToolkitTool } from '../toolkit/toolkitStore';
import { TOOLKIT_COPY, TOOLKIT_ICONS, type ToolkitToolId } from '../toolkit/toolkitCatalog';
import { toolResults } from '../toolkit/toolkitResults';
import { RETRO_TOOL, cardVotes, retroToMarkdown } from '../toolkit/retro/retroLogic';
import { newId, copyText } from '../toolkit/shared';
import { useFeatureEnabled, useConsoleConfig } from '../console/consoleConfig';
import { recommendationLabel } from '../console/interviewDomain';
import { getRubricTemplate } from '../console/logic/rubricTemplates';
import { scoreRubric } from '../console/logic/scoreRubric';
import { useStudioSessionActions, useStudioSessionData } from '../console/StudioSessionProvider';
import { useStudioField } from '../console/studioStore';
import { toolResultNotes, useBoardPush } from './boardPushFeedback';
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
import { useChromeMenu } from './IdeaBoardInfoPopover';
import { MenuItem, menuKeyDown } from './IdeaNodeActionMenu';
import type { BoardView } from './BoardViewSwitch';
import { whenIdle } from './whenIdle';
import { isImeComposing } from '@/lib/utils/keyboard';
import './pinned-tools.css';

const DEFAULT_EXPANDED_H = 360;
const MIN_DOCK_H = 200;
const MAX_DOCK_H = 700;
/** The console bar's lift off the board's foot (`.pinned-dock--floating` bottom). */
const DOCK_BAR_OFFSET = 16;
/** Clear space between the bar and the board above it. */
const DOCK_BAR_GAP = 8;

function clampHeight(val: number): number {
  return Math.round(clamp(val, MIN_DOCK_H, MAX_DOCK_H));
}

function heightKey(modeId: string): string {
  return `linear-pad:dock-height:${modeId}`;
}

function collapsedKey(modeId: string): string {
  return `linear-pad:dock-collapsed:${modeId}`;
}

function readStoredHeight(modeId: string): number {
  const fallback = DEFAULT_EXPANDED_H;
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(heightKey(modeId));
    if (raw) {
      const val = parseInt(raw, 10);
      if (Number.isFinite(val)) return clampHeight(val);
    }
  } catch {
    // Ignore storage issues.
  }
  return fallback;
}

function tabKey(modeId: string): string {
  return `linear-pad:dock-tab:${modeId}`;
}

/** The tab this mode's dock last showed, if it still has it. */
function readStoredTab(modeId: string, tabs: readonly DockTabSpec[]): string {
  const fallback = tabs[0]?.id ?? '';
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(tabKey(modeId));
    return raw && tabs.some((tab) => tab.id === raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage issues.
  }
}

function readStoredCollapsed(modeId: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(collapsedKey(modeId));
    if (raw !== null) return raw === 'true';
    return true;
  } catch {
    return true;
  }
}

// ---------------------------------------------------------------------------
// Retro Dock Views
// ---------------------------------------------------------------------------

function RetroRevealTab() {
  const { state, dispatch, room } = useToolkitTool(RETRO_TOOL);
  const canControl = room.isHost;

  return (
    <div className="flex h-full flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div>
          <h4 className="text-sm font-semibold text-text">Facilitator phase control</h4>
          <p className="text-xs text-text-3">
            Blind writing and phases for the Retro Board tool&apos;s cards (not the canvas notes).
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canControl && (
            <button
              tabIndex={0}
              type="button"
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition',
                state.blind
                  ? 'bg-amber-500/15 text-amber-600 hover:bg-amber-500/25 dark:text-amber-400'
                  : 'bg-mint-500/15 text-mint-600 hover:bg-mint-500/25 dark:text-mint-400',
              )}
              onClick={() => dispatch({ type: 'setBlind', blind: !state.blind })}
            >
              {state.blind ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
              {state.blind ? 'Blind writing on' : 'Cards revealed'}
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {(['write', 'vote', 'discuss'] as const).map((phase) => {
          const isActive = state.phase === phase;
          const labels = {
            write: '1. Write phase',
            vote: '2. Dot voting',
            discuss: '3. Group discussion',
          };
          const hints = {
            write: 'Teammates add cards to the Retro Board tool’s columns.',
            vote: `Dot-voting active (${state.votesPerPerson} votes per person).`,
            discuss: 'Discuss top-voted topics and assign action items.',
          };

          return (
            <button
              tabIndex={!canControl ? -1 : 0}
              key={phase}
              type="button"
              disabled={!canControl}
              className={cn(
                'flex flex-col gap-1 rounded-xl border p-3 text-left transition',
                isActive
                  ? 'border-accent bg-accent/10 shadow-sm'
                  : 'border-border/70 bg-panel2/50 hover:bg-panel2',
              )}
              onClick={() => dispatch({ type: 'setPhase', phase })}
            >
              <div className="flex items-center justify-between text-xs font-bold text-text">
                <span>{labels[phase]}</span>
                {isActive && <CheckIcon size={14} className="text-accent" />}
              </div>
              <span className="text-[length:var(--fs-tight)] leading-relaxed text-text-3">
                {hints[phase]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RetroTallyTab() {
  const { state, dispatch, room } = useToolkitTool(RETRO_TOOL);
  const canControl = room.isHost;

  const rankedCards = useMemo(() => {
    return [...state.cards]
      .map((c) => ({
        ...c,
        votes: cardVotes(state, c.id),
      }))
      .filter((c) => c.votes > 0)
      .sort((a, b) => b.votes - a.votes);
  }, [state]);

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
        <div>
          <h4 className="text-sm font-semibold text-text">Dot-vote tally</h4>
          <p className="text-xs text-text-3">
            Dot votes on the Retro Board tool&apos;s cards. Votes on canvas cards rank in the
            Outline&apos;s Voted filter.
          </p>
        </div>
        {canControl && (
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-text-2">
              <span>Votes per person:</span>
              <select
                className="rounded border border-border bg-panel px-2 py-0.5 text-xs text-text"
                value={state.votesPerPerson}
                onChange={(e) =>
                  dispatch({ type: 'setVotesPerPerson', count: parseInt(e.target.value, 10) })
                }
              >
                {[3, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {rankedCards.length === 0 ? (
          <div className="flex h-32 items-center justify-center text-xs text-text-3">
            No votes on the Retro Board tool yet. Switch to the dot voting phase on the Blind /
            reveal tab.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {rankedCards.map((card, idx) => (
              <div
                key={card.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-panel2/60 p-2.5 text-xs"
              >
                <div className="flex items-start gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/15 font-mono text-[length:var(--fs-tight)] font-bold text-accent">
                    {idx + 1}
                  </span>
                  <span className="text-text">{card.text}</span>
                </div>
                <span className="flex shrink-0 items-center gap-1 rounded bg-accent/20 px-1.5 py-0.5 font-mono font-semibold text-accent">
                  <VoteIcon size={11} /> {card.votes}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RetroExportTab() {
  const { state, dispatch } = useToolkitTool(RETRO_TOOL);
  const [newAction, setNewAction] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const board = useBoardPush();
  const Results = board.landed ? CheckIcon : TOOLKIT_ICONS.results;

  const handleAdd = () => {
    if (!newAction.trim()) return;
    dispatch({
      type: 'addAction',
      id: newId(),
      text: newAction.trim(),
      ownerName: newOwner.trim() || 'Team',
    });
    setNewAction('');
    setNewOwner('');
  };

  const handleExportMarkdown = () => {
    void copyText(retroToMarkdown(state)).then(setCopied);
  };

  // The same cards as the rail's "Results to board": action items, then the top-voted cards.
  const handleToBoard = () => {
    const results = toolResults('retro', { retro: state });
    if (!results.cards.length) board.say(results.empty ?? 'Nothing to share yet');
    else board.push(toolResultNotes('retro', results));
  };

  return (
    <div className="flex h-full flex-col gap-3 p-4">
      <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
        <div>
          <h4 className="text-sm font-semibold text-text">Retrospective action items</h4>
          <p className="text-xs text-text-3">Commit to concrete owners and takeaways.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-2.5 py-1 text-xs font-medium text-text hover:bg-panel2"
            title="Put the action items and top-voted cards on the board as cards"
            onClick={handleToBoard}
          >
            <Results size={13} aria-hidden />
            <span role={board.feedback ? 'status' : undefined}>
              {board.feedback ?? TOOLKIT_COPY.results}
            </span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-panel px-2.5 py-1 text-xs font-medium text-text hover:bg-panel2"
            onClick={handleExportMarkdown}
          >
            {copied ? <CheckIcon size={13} aria-hidden /> : <DownloadIcon size={13} aria-hidden />}
            {copied ? 'Copied' : 'Copy Markdown'}
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          placeholder="New action item"
          className="flex-1 rounded-lg border border-border bg-panel px-3 py-1.5 text-xs text-text outline-none focus:border-accent"
          value={newAction}
          onChange={(e) => setNewAction(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !isImeComposing(e) && handleAdd()}
        />
        <input
          type="text"
          placeholder="Owner (optional)"
          className="w-32 rounded-lg border border-border bg-panel px-3 py-1.5 text-xs text-text outline-none focus:border-accent"
          value={newOwner}
          onChange={(e) => setNewOwner(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !isImeComposing(e) && handleAdd()}
        />
        <button
          tabIndex={0}
          type="button"
          className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-50"
          disabled={!newAction.trim()}
          onClick={handleAdd}
        >
          <PlusIcon size={13} /> Add
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {state.actions.length === 0 ? (
          <div className="flex h-24 items-center justify-center text-xs text-text-3">
            No action items recorded yet.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {state.actions.map((action) => (
              <div
                key={action.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-panel2/40 px-3 py-2 text-xs"
              >
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={action.done}
                    onChange={() => dispatch({ type: 'toggleAction', id: action.id })}
                    className="rounded border-border text-accent focus:ring-accent"
                  />
                  <span className={cn('text-text', action.done && 'line-through opacity-60')}>
                    {action.text}
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-panel px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold text-text-2">
                    {action.ownerName}
                  </span>
                  <button
                    tabIndex={0}
                    type="button"
                    className="text-text-3 hover:text-bad"
                    onClick={() => dispatch({ type: 'removeAction', id: action.id })}
                    aria-label="Remove action item"
                  >
                    <Trash2Icon size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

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
  const panelsButtonRef = useRef<HTMLButtonElement>(null);
  const panelsMenuRef = useRef<HTMLDivElement>(null);
  const closePanelsMenu = useChromeMenu(
    panelsMenuOpen,
    () => setPanelsMenuOpen(false),
    panelsMenuRef,
    panelsButtonRef,
  );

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
  const warmForms = isVisible && mode.id === 'interview';
  useEffect(
    () => (warmForms ? whenIdle(() => void loadIdeaInterviewBodies()) : undefined),
    [warmForms],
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
    publishDockPanels(servesPanels ? tabs.flatMap((tab) => interviewPanel(tab.id)?.id ?? []) : []);
  }, [servesPanels, tabs]);
  useEffect(() => () => publishDockPanels([]), []);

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

      {/* Compact bottom bar with a grouped panel picker. */}
      <div ref={barRef} className="pinned-dock__console-bar">
        {/* Mode pill: switches mode when the host can, else names it. */}
        <button
          tabIndex={0}
          ref={modeButtonRef}
          type="button"
          onClick={() => {
            setPanelsMenuOpen(false);
            if (onSelectMode) setModeMenuOpen((open) => !open);
          }}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface-2/70 text-text border border-border/60 transition-colors',
            onSelectMode
              ? 'cursor-pointer hover:bg-surface-3/80 hover:border-accent/40'
              : 'cursor-default',
          )}
          title={onSelectMode ? 'Switch board mode' : undefined}
          aria-expanded={onSelectMode ? modeMenuOpen : undefined}
          aria-haspopup={onSelectMode ? 'menu' : undefined}
        >
          <mode.icon size={13} className="text-accent" />
          <span>{mode.label}</span>
          {onSelectMode ? (
            <ChevronUpIcon
              size={11}
              className={cn('text-text-muted transition-transform', modeMenuOpen && 'rotate-180')}
            />
          ) : null}
        </button>

        {activeTab ? (
          <button
            tabIndex={0}
            ref={panelsButtonRef}
            type="button"
            className="pinned-dock__panel-picker"
            aria-label={
              tabs.length === 1
                ? `${minimized ? 'Open' : 'Close'} ${activeTab.label}`
                : `Choose ${mode.label} panel; current ${activeTab.label}`
            }
            aria-haspopup={tabs.length > 1 ? 'menu' : undefined}
            aria-expanded={tabs.length > 1 ? panelsMenuOpen : !minimized}
            onClick={() => {
              setModeMenuOpen(false);
              if (tabs.length === 1) setCollapsed(!minimized);
              else setPanelsMenuOpen((open) => !open);
            }}
          >
            <activeTab.icon size={13} className="text-accent" />
            <span>{activeTab.label}</span>
            {tabs.length > 1 ? <ChevronUpIcon size={11} className="text-text-3" /> : null}
          </button>
        ) : null}

        {/* Quick minimize / close toggle */}
        {tabs.length > 1 ? (
          <button
            tabIndex={0}
            type="button"
            className="pinned-dock__icon-btn ml-1"
            onClick={() => setCollapsed(!minimized)}
            aria-label={minimized ? 'Expand dock' : 'Collapse dock'}
            title={minimized ? 'Expand' : 'Collapse'}
          >
            {minimized ? <ChevronUpIcon size={14} /> : <ChevronDownIcon size={14} />}
          </button>
        ) : null}
      </div>
      {tabs.length > 1 && panelsMenuOpen ? (
        <div
          ref={panelsMenuRef}
          role="menu"
          aria-label={`${mode.label} panels`}
          className="idea-menu pinned-dock__panels-menu"
          onKeyDown={(event) => {
            menuKeyDown(event);
            event.stopPropagation();
          }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {clusters.map((cluster) => {
            const clusterTabs = tabs.filter((tab) => cluster.tabIds.includes(tab.id));
            if (!clusterTabs.length) return null;
            return (
              <div key={cluster.id} role="group" aria-label={cluster.label}>
                <div className="idea-menu__heading">{cluster.label}</div>
                {clusterTabs.map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <MenuItem
                      key={tab.id}
                      icon={<Icon size={14} />}
                      label={tab.label}
                      checked={tab.id === activeTabId}
                      onSelect={() => {
                        closePanelsMenu();
                        selectTab(tab.id);
                        setCollapsed(false);
                      }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : null}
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
