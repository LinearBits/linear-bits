import { lazy, memo, Suspense, useCallback, useMemo, useRef, type ReactNode } from 'react';
import {
  ChevronsDownUpIcon,
  CrosshairIcon,
  FileQuestionIcon,
  FileTextIcon,
  KeyboardIcon,
  LockIcon,
  LockOpenIcon,
  Maximize2Icon,
  Minimize2Icon,
  MoveIcon,
  PaletteIcon,
  PanelRightOpenIcon,
  PuzzleIcon,
  RotateCcwIcon,
  Trash2Icon,
  TrendingUpIcon,
  XIcon,
} from 'lucide-react';
import {
  ACCENTS,
  FIT_PADDING_FOCUS,
  FIT_VIEW_DURATION_MS,
} from '@/surfaces/collaboration/canvas/ui/canvasTokens';
import { togglePanelCollapse } from '@/surfaces/collaboration/canvas/nodes/panelCollapse';
import {
  PanelHeaderGrip,
  PanelHeaderIcon,
  nodeIconGlyph,
  nodeText,
  type HeaderDensity,
  type PanelHeaderActionVariant,
} from '@/components/shared/nodeui';
import { useCanvasActions } from '@/lib/canvas/canvasActions';
import { useCanvasStatic } from '@/lib/canvas/canvasContext';
import { NodeHeader, NodeHeaderAction, NodeHeaderActions, NodeHeaderTitle } from './NodeHeader';
import { writeClipboardText } from '@/platform/clipboard';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useBoard } from '@/surfaces/collaboration/board';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';
import type { PanelFlowNode, PanelNodeData } from '@/lib/canvas/panelTypes';
import { panelAccent, panelKindIcon } from '@/components/shared/nodeui/panelIcons';
import { isConceptCourse } from '@/lib/canvas/conceptCourse';
import { useDesignHybridHidesTransport } from '@/shell/design/designHybridState';
import { cn } from '@/lib/utils/cn';
import { StudioBadge, StudioMetaLabel } from '@/shell/studioPrimitives';
import { STUDIO_CHANNEL_META } from '@/shell/studioChrome';
import { channelFor } from '@/lib/canvas/consoleChannels';
import { useStudioCanvasToolsApi } from '@/surfaces/learning/learn/studio/chrome/studioCanvasToolsStore';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';

const ProblemHeaderMeta = lazy(() =>
  import('./problem/ProblemHeaderChrome').then((module) => ({
    default: module.ProblemHeaderMeta,
  })),
);
const ProblemHeaderActions = lazy(() =>
  import('./problem/ProblemHeaderChrome').then((module) => ({
    default: module.ProblemHeaderActions,
  })),
);
const ProblemVerifiedBadge = lazy(() =>
  import('@/surfaces/learning/learn/problems/verified/ProblemVerifiedBadge').then((module) => ({
    default: module.ProblemVerifiedBadge,
  })),
);
const BriefGuidedToggle = lazy(() =>
  import('./problem/BriefGuidedToggle').then((module) => ({
    default: module.BriefGuidedToggle,
  })),
);
const BoardCoachStrip = lazy(() =>
  import('./visualize/BoardCoachStrip').then((module) => ({
    default: module.BoardCoachStrip,
  })),
);
const HeaderPlay = lazy(() =>
  import('./PanelHeaderControls').then((module) => ({ default: module.HeaderPlay })),
);
const HeaderInputSelect = lazy(() =>
  import('./PanelHeaderControls').then((module) => ({ default: module.HeaderInputSelect })),
);
const HeaderStep = lazy(() =>
  import('./PanelHeaderControls').then((module) => ({ default: module.HeaderStep })),
);
const PanelHeaderLayoutMenu = lazy(() =>
  import('@/surfaces/collaboration/canvas/ui/PanelHeaderLayoutMenu').then((module) => ({
    default: module.PanelHeaderLayoutMenu,
  })),
);
const PanelNodePresence = lazy(async () => {
  const [{ NodePresenceAvatars }, { useCanvasCollabOptional, usePeerSelectionsOptional }] =
    await Promise.all([
      import('@/surfaces/collaboration/collab/NodePresenceAvatars'),
      import('@/surfaces/collaboration/collab/canvasCollabContext'),
    ]);
  type Peers = Parameters<typeof NodePresenceAvatars>[0]['peers'];
  // Peer selections change rarely (cursor and viewport flushes do not reach this
  // context), and then only the headers whose own avatars changed re-render.
  const Avatars = memo(
    function Avatars({ peers, nodeId }: { peers: Peers; nodeId: string; sig: string }) {
      return <NodePresenceAvatars peers={peers} nodeId={nodeId} className="ms-1" />;
    },
    (a, b) => a.sig === b.sig && a.nodeId === b.nodeId,
  );
  function Presence({ nodeId }: { nodeId: string }) {
    const collab = useCanvasCollabOptional();
    const peers = usePeerSelectionsOptional();
    if (!collab?.isCollaborating || !peers) return null;
    const here = peers.filter((p) => p.selection.includes(nodeId));
    const sig = here.map((p) => `${p.id}\u0001${p.name}\u0001${p.color}`).join('\u0002');
    return <Avatars peers={here} nodeId={nodeId} sig={sig} />;
  }
  return { default: Presence };
});
const PanelTraceAction = lazy(async () => {
  const [{ useCanvasFrame }, { traceOutputForPanel }] = await Promise.all([
    import('@/lib/canvas/canvasContext'),
    import('@/lib/canvas'),
  ]);
  function TraceAction({ kind, onPreview }: { kind: string | undefined; onPreview: () => void }) {
    // The frame context moves on every playback tick, and every expanded
    // visualize header mounts this action: the frame is only needed on click,
    // so it is read through a ref and the button element stays the same one
    // (React skips it) instead of re-rendering N header buttons per frame.
    const { frames, player } = useCanvasFrame();
    const latest = useRef({ kind, frames, index: player.index, onPreview });
    latest.current = { kind, frames, index: player.index, onPreview };
    const onClick = useCallback(() => {
      const current = latest.current;
      const snippet = traceOutputForPanel(current.kind ?? '', current.frames, current.index);
      // Best-effort: the preview opens either way, but an unhandled
      // rejection here would surface as a page-level error.
      void writeClipboardText(snippet).catch(() => undefined);
      current.onPreview();
    }, []);
    return useMemo(
      () => (
        <NodeHeaderAction variant="toggle" title="Preview trace" onClick={onClick}>
          <FileTextIcon className={nodeIconGlyph} />
        </NodeHeaderAction>
      ),
      [onClick],
    );
  }
  return { default: TraceAction };
});

function headerKindIcon(kind: string | undefined, interview: boolean): ReactNode {
  if (interview) {
    const ch = channelFor(kind);
    if (ch) {
      const Icon = ch.icon;
      return <Icon className={nodeIconGlyph} />;
    }
  }
  return panelKindIcon(kind ?? '') ?? <FileQuestionIcon className={nodeIconGlyph} />;
}

/** Console-mode sharing hint after the title (design: "· shared" / "· private"). */
const CONSOLE_META: Record<string, string> = {
  whiteboard: 'shared',
  'collab-code': 'shared',
  notes: 'private',
  workbench: 'prompt',
  'interview-session': 'host ops',
  'interview-evaluation': 'private',
  'interview-room': 'host',
  'interview-timeline': 'session',
  'interview-scorecard': 'private',
  'interview-export': 'handoff',
  'interview-recap': 'private',
  'prep-brief': 'step 1',
  'prep-agenda': 'step 2',
};

const CONSOLE_TITLE: Record<string, string> = {
  whiteboard: 'Board',
  'collab-code': 'Code',
  notes: 'Notes',
  workbench: 'Prompt',
  'interview-session': 'Session',
  'interview-evaluation': 'Review',
  'prep-brief': 'Interview Setup',
  'prep-loop': 'Interview Loop',
  'prep-agenda': 'Plan & Questions',
  'prep-questions': 'Question Bank',
  'prep-defaults': 'Room Access',
};

/** What a read-only seat keeps: actions that change only this viewer's view. */
const VIEW_ONLY_ACTIONS = new Set(['focus', 'bigo', 'side']);

/**
 * A single header action. Every panel action is declared here and rendered as a
 * visible button in the header action bar — nothing is hidden behind an overflow
 * "three-dot" menu. `group` places the action in a segment; a divider is drawn
 * before the `danger` segment so destructive actions read apart from benign ones.
 */
interface NodeAction {
  id: string;
  title: string;
  icon: ReactNode;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  variant?: PanelHeaderActionVariant;
  className?: string;
}

function ActionBar({ actions }: { actions: NodeAction[] }) {
  return (
    <>
      {actions.map((a, i) => {
        const prevDanger = i > 0 && actions[i - 1]?.danger;
        const dividerBefore = a.danger && !prevDanger;
        return (
          <span key={a.id} className="contents">
            {dividerBefore && (
              <span
                aria-hidden
                className="panel-node-header__divider mx-0.5 h-3.5 w-px self-center bg-edge"
              />
            )}
            <NodeHeaderAction
              variant={a.variant ?? (a.danger ? 'danger' : 'toggle')}
              active={!!a.active}
              disabled={!!a.disabled}
              title={a.title}
              onClick={a.onClick}
              {...(a.className ? { className: a.className } : {})}
            >
              {a.icon}
            </NodeHeaderAction>
          </span>
        );
      })}
    </>
  );
}

export function PanelNodeHeader({
  id,
  data,
  accent,
  selected,
  collapsed,
  density,
  mode,
  showBigO,
  onToggleBigO,
  showSideToggle,
  sideOpen,
  sideLabel,
  onToggleSide,
  inlineToolbar,
  titleAccessory,
  hideIdentity = false,
  headerClassName,
}: {
  id: string;
  data: PanelNodeData;
  accent: string;
  selected: boolean;
  collapsed: boolean;
  density: HeaderDensity;
  mode: string;
  showBigO: boolean;
  onToggleBigO: () => void;
  showSideToggle: boolean;
  sideOpen: boolean;
  sideLabel: string;
  onToggleSide: () => void;
  inlineToolbar?: ReactNode;
  titleAccessory?: ReactNode;
  hideIdentity?: boolean;
  headerClassName?: string;
}) {
  const { setNodes, setEdges, fitView, getNode } = useBoard();
  const { setTracePreviewOpen } = useWorkspaceChrome();
  const { canvasVariant, problemFocused } = useWorkspaceNavigation();
  const dojoEnabled = useFeatureFlag('dojo');
  const {
    spawnConnectedPanel,
    openPatternLesson,
    toggleMaximizePanel,
    toggleCollapsePanel,
    hidePanel,
    canModifyCanvas = true,
  } = useCanvasActions();
  const { plugin, item, selectedPatternLessonId = null } = useCanvasStatic();
  const studioContent = useCodeStudioContentOptional();
  const canvasTools = useStudioCanvasToolsApi();
  const boardCollab = useCanvasCollabOptional();
  const boardPurpose = boardCollab?.session.boardPurpose;
  const hostsProblemChrome = !!canvasTools?.hostsChrome;
  const locked = !!data.locked;
  const isViz = data.kind === 'viz';
  const isWorkbench = data.kind === 'workbench';
  const isProblem = data.kind === 'problem';
  const hybridHidesTransport = useDesignHybridHidesTransport(plugin.meta.designHybrid);
  const isStaticViz = !!plugin.meta.static || hybridHidesTransport;
  const conceptCourse = isConceptCourse(item);
  const hasCode = Boolean(studioContent?.reference);
  const hasReassemble = studioContent?.hasReassemble ?? false;

  // Collapse and maximize are mutually exclusive — collapsing a maximized panel
  // (or maximizing a collapsed one) clears the other flag so the console grid
  // never renders a full-band empty shell.
  const minimize = () => {
    if (toggleCollapsePanel) {
      toggleCollapsePanel(id);
      return;
    }
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== id) return n;
        const toggled = togglePanelCollapse(n as PanelFlowNode);
        const d = toggled.data as PanelNodeData & { maximized?: boolean };
        return d.maximized ? { ...toggled, data: { ...d, maximized: false } } : toggled;
      }),
    );
  };

  const maximized = !!(data as { maximized?: boolean }).maximized;
  const toggleMaximize = () => {
    if (toggleMaximizePanel) {
      toggleMaximizePanel(id);
      return;
    }
    setNodes((nds) =>
      nds.map((n) => {
        const d = (n.data ?? {}) as PanelNodeData & { maximized?: boolean };
        if (n.id === id) {
          return {
            ...n,
            data: { ...d, maximized: !maximized, collapsed: false, unplugged: false },
          };
        }
        return d.maximized ? { ...n, data: { ...d, maximized: false } } : n;
      }),
    );
  };

  const focus = () => {
    const n = getNode(id);
    if (n) {
      void fitView({ padding: FIT_PADDING_FOCUS, duration: FIT_VIEW_DURATION_MS, nodes: [n] });
    }
  };

  const remove = () => {
    setNodes((nds) => nds.filter((n) => n.id !== id));
    setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
  };

  const cycleAccent = () =>
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== id) return n;
        const d = (n.data ?? {}) as PanelNodeData;
        const cur = d.accent ?? panelAccent(d.kind);
        const idx = Math.max(0, ACCENTS.indexOf(cur));
        return { ...n, data: { ...d, accent: ACCENTS[(idx + 1) % ACCENTS.length] } };
      }),
    );

  const toggleLock = () =>
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== id) return n;
        const d = (n.data ?? {}) as PanelNodeData;
        const next = !d.locked;
        return { ...n, draggable: !next, data: { ...d, locked: next } };
      }),
    );

  const canSpawn = (isWorkbench || isViz) && mode === 'visualize';
  const showInlineSideToggle = showSideToggle && !isViz && !isWorkbench;

  // Console chrome applies only on the standalone interview canvas — a problem
  // opened FROM an interview (problemFocused) keeps the full action set.
  const interview = canvasVariant === 'interview' && !problemFocused;
  const learnStudio = mode === 'learn';
  const showBoardCoach = isViz && learnStudio && problemFocused && !isStaticViz && !conceptCourse;
  // Tabbed channels (interview Session/Eval, design board) skip the title row so
  // segmented tabs sit in the identity slot.
  const tabsHeader =
    hideIdentity ||
    (interview && (data.kind === 'interview-session' || data.kind === 'interview-evaluation'));
  // Understand is a full-page `overview` node — expanded it hosts title/meta on
  // the book page; collapsed chrome still shows catalog identity in the header.
  const isCatalogProblemPanel = isProblem || data.kind === 'overview';
  const showCatalogProblemIdentity = learnStudio && isCatalogProblemPanel;
  const displayTitle = showCatalogProblemIdentity
    ? item.title
    : interview
      ? (CONSOLE_TITLE[data.kind ?? ''] ?? data.title)
      : data.title;
  const displayMeta =
    interview && !collapsed
      ? data.kind === 'notes' && (boardPurpose === 'study' || boardCollab?.isCollaborating)
        ? 'shared'
        : CONSOLE_META[data.kind ?? '']
      : undefined;
  // Console / learn studio: mono channel label before the title (BOARD / PROBLEM),
  // skipped when it only repeats the title (NOTES / Notes). Catalog problem
  // panels show the problem name — no "PROBLEM" prefix.
  const channelMetaRaw =
    (interview || learnStudio) && !collapsed && !showCatalogProblemIdentity
      ? STUDIO_CHANNEL_META[data.kind ?? '']
      : undefined;
  const channelMeta =
    channelMetaRaw &&
    displayTitle &&
    channelMetaRaw.toLowerCase() !== String(displayTitle).toLowerCase()
      ? channelMetaRaw.toUpperCase()
      : undefined;
  const maximizeAction: NodeAction = {
    id: 'maximize',
    title: maximized ? 'Restore studio grid' : 'Expand to full canvas',
    icon: maximized ? (
      <Minimize2Icon className={nodeIconGlyph} />
    ) : (
      <Maximize2Icon className={nodeIconGlyph} />
    ),
    onClick: toggleMaximize,
    active: maximized,
  };

  // Canvas-level layout tools live on the problem Brief when it is hosting chrome;
  // otherwise StudioTopBar falls back (quiz jigsaw / maximize / collapse).
  const problemLayoutActions: NodeAction[] =
    learnStudio && isProblem && hostsProblemChrome && canvasTools
      ? [
          {
            id: 'reset-layout',
            title: 'Reset layout',
            icon: <RotateCcwIcon className={nodeIconGlyph} />,
            onClick: canvasTools.onResetLayout,
          },
          {
            id: 'toggle-layout',
            title: canvasTools.layoutUnlocked ? 'Lock layout' : 'Unlock arrange',
            icon: canvasTools.layoutUnlocked ? (
              <MoveIcon className={nodeIconGlyph} />
            ) : (
              <LockIcon className={nodeIconGlyph} />
            ),
            onClick: canvasTools.onToggleLayout,
            active: canvasTools.layoutUnlocked,
          },
        ]
      : [];

  // Every action is a visible button — ordered by frequency, destructive last.
  // Interview panels are a docked dashboard, so they keep just two: collapse and
  // remove (the rack rail handles plug/unplug + adding).
  const removeAction: NodeAction = {
    id: 'remove',
    title: 'Delete panel',
    icon: <Trash2Icon className={nodeIconGlyph} />,
    onClick: remove,
    danger: true,
    disabled: locked,
  };

  // Learn Studio panels aren't hard-deleted (the mosaic rebuilds its node set) —
  // instead they hide to the restore tray via the canvas-owned hidePanel action.
  const studioHideAction: NodeAction | null =
    learnStudio && hidePanel && data.closable
      ? {
          id: 'hide',
          title: 'Hide from board',
          icon: <XIcon className={nodeIconGlyph} />,
          onClick: () => hidePanel(id),
          danger: true,
        }
      : null;

  const headerActions: NodeAction[] = collapsed
    ? [
        {
          id: 'restore',
          title: 'Restore panel',
          icon: <ChevronsDownUpIcon className={nodeIconGlyph} />,
          onClick: minimize,
        },
        // Interview keeps delete visible when collapsed so docked panels can
        // still be removed without expanding first. Learn Studio panels hide
        // to the restore tray instead of hard-deleting (the mosaic rebuilds
        // its node set, so a removed node would silently reappear).
        ...(interview ? ([removeAction] satisfies NodeAction[]) : []),
        ...(studioHideAction ? [studioHideAction] : []),
      ]
    : interview
      ? [
          maximizeAction,
          {
            id: 'minimize',
            title: 'Collapse panel',
            icon: <ChevronsDownUpIcon className={nodeIconGlyph} />,
            onClick: minimize,
          },
          removeAction,
        ]
      : learnStudio
        ? [...problemLayoutActions, ...(studioHideAction ? [studioHideAction] : [])]
        : [
            ...((isViz || isWorkbench) && mode === 'visualize'
              ? ([
                  {
                    id: 'bigo',
                    title: showBigO ? 'Hide Big-O cost' : 'Show Big-O cost',
                    icon: <TrendingUpIcon className={nodeIconGlyph} />,
                    onClick: onToggleBigO,
                    active: showBigO,
                  },
                ] satisfies NodeAction[])
              : []),
            ...(showInlineSideToggle
              ? ([
                  {
                    id: 'side',
                    title: sideOpen ? `Hide ${sideLabel} panel` : `Show ${sideLabel} panel`,
                    icon: <PanelRightOpenIcon className={nodeIconGlyph} />,
                    onClick: onToggleSide,
                    active: sideOpen,
                  },
                ] satisfies NodeAction[])
              : []),
            ...(canSpawn
              ? ([
                  {
                    id: 'add-structure',
                    // Both this and "Add Recall panel" spawn a panel titled
                    // "Build" — the menu named two things that are one thing.
                    title: 'Add Build panel · structure',
                    icon: <PuzzleIcon className={nodeIconGlyph} />,
                    // Node ids stay `reassemble`/`recall` for distinct spawn/focus;
                    // layoutWiring canonicalizes data.kind → build + initialBuildMode.
                    onClick: () => spawnConnectedPanel('reassemble', id),
                    disabled: !hasReassemble,
                  },
                  {
                    id: 'add-recall',
                    title: 'Add Build panel · recall',
                    icon: <KeyboardIcon className={nodeIconGlyph} />,
                    onClick: () => spawnConnectedPanel('recall', id),
                    disabled: !hasCode,
                  },
                ] satisfies NodeAction[])
              : []),
            {
              id: 'focus',
              title: 'Focus panel',
              icon: <CrosshairIcon className={nodeIconGlyph} />,
              onClick: focus,
            },
            {
              id: 'accent',
              title: 'Cycle accent',
              icon: <PaletteIcon className={nodeIconGlyph} />,
              onClick: cycleAccent,
            },
            {
              id: 'lock',
              title: locked ? 'Unlock panel' : 'Lock panel',
              icon: locked ? (
                <LockOpenIcon className={nodeIconGlyph} />
              ) : (
                <LockIcon className={nodeIconGlyph} />
              ),
              onClick: toggleLock,
              active: locked,
            },
            {
              id: 'minimize',
              title: 'Minimize panel',
              icon: <ChevronsDownUpIcon className={nodeIconGlyph} />,
              onClick: minimize,
            },
            removeAction,
          ];
  // A read-only seat (a viewer, a read-only embed) may look but not rearrange:
  // these writes would stay local until the next remote change undid them.
  const actions = canModifyCanvas
    ? headerActions
    : headerActions.filter((action) => VIEW_ONLY_ACTIONS.has(action.id));

  const titleClassName = cn(
    nodeText.tight,
    'panel-node-header__title flex min-w-0 items-center gap-1.5 leading-none',
    locked ? 'cursor-default' : undefined,
  );

  return (
    <NodeHeader
      selected={selected}
      collapsed={collapsed}
      locked={locked}
      density={density}
      className={cn(
        'panel-node-header',
        selected && 'panel-node-header--selected',
        collapsed && 'panel-node-header--collapsed',
        locked && 'panel-node-header--locked',
        showCatalogProblemIdentity && !collapsed && 'panel-node-header--with-problem-meta',
        headerClassName,
      )}
      style={{ ['--panel-accent' as string]: accent }}
    >
      {!locked && mode !== 'visualize' && <PanelHeaderGrip density={density} />}
      {tabsHeader && !learnStudio ? (
        <PanelHeaderIcon density={density} className="panel-node-header__icon shrink-0">
          {headerKindIcon(data.kind, interview)}
        </PanelHeaderIcon>
      ) : null}
      {!tabsHeader ? (
        showCatalogProblemIdentity ? (
          <div className="panel-node-header__identity panel-node-header__identity--catalog flex min-w-0 flex-1 items-stretch gap-1.5">
            <PanelHeaderIcon
              density={density}
              className="panel-node-header__icon panel-node-header__icon--catalog shrink-0 self-stretch"
            >
              <FileTextIcon className={nodeIconGlyph} aria-hidden />
            </PanelHeaderIcon>
            <div className="panel-node-header__catalog-copy flex min-w-0 flex-1 flex-col gap-px">
              <NodeHeaderTitle density={density} className={titleClassName}>
                <h1 className="panel-node-header__title-main min-w-0 truncate font-semibold text-ink">
                  {displayTitle}
                </h1>
                <Suspense fallback={null}>
                  <ProblemVerifiedBadge itemId={item.id} className="panel-node-header__verified" />
                </Suspense>
              </NodeHeaderTitle>
              {!collapsed ? (
                <Suspense fallback={null}>
                  <ProblemHeaderMeta
                    item={item}
                    plugin={plugin}
                    selectedPatternLessonId={selectedPatternLessonId}
                    {...(openPatternLesson ? { openPatternLesson } : {})}
                  />
                </Suspense>
              ) : null}
            </div>
            {titleAccessory ? (
              <div className="panel-node-header__title-accessory nodrag flex shrink-0 items-center gap-2">
                {titleAccessory}
              </div>
            ) : null}
          </div>
        ) : (
          <div
            className={cn(
              'panel-node-header__identity flex min-w-0 items-center',
              inlineToolbar ? 'flex-initial' : 'flex-1',
              titleAccessory ? 'gap-2' : 'gap-1.5',
            )}
          >
            {!learnStudio ? (
              <PanelHeaderIcon density={density} className="panel-node-header__icon shrink-0">
                {headerKindIcon(data.kind, interview)}
              </PanelHeaderIcon>
            ) : null}
            <NodeHeaderTitle density={density} className={titleClassName}>
              {channelMeta ? (
                <StudioMetaLabel
                  className={cn('shrink-0', interview && 'panel-node-header__channel-label')}
                >
                  {channelMeta}
                </StudioMetaLabel>
              ) : null}
              <span
                className={cn(
                  'panel-node-header__title-main min-w-0 truncate font-medium',
                  interview ? 'panel-node-header__title-main--channel' : 'text-ink',
                )}
              >
                {displayTitle}
              </span>
              {displayMeta ? (
                <StudioBadge
                  tone={
                    displayMeta === 'shared' || displayMeta === 'host' || displayMeta === 'host ops'
                      ? 'success'
                      : 'default'
                  }
                  className="shrink-0"
                >
                  {displayMeta}
                </StudioBadge>
              ) : null}
            </NodeHeaderTitle>
            {titleAccessory ? (
              <div className="panel-node-header__title-accessory nodrag flex shrink-0 items-center gap-2">
                {titleAccessory}
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {mode === 'visualize' ? (
        <Suspense fallback={null}>
          <PanelNodePresence nodeId={id} />
        </Suspense>
      ) : null}

      {inlineToolbar}

      {/* Catalog problem identity (title + meta) lives in the header; tools trail.
          Guide/Clear sits outside panel-node-header__actions so canvas hover-reveal
          chrome does not hide it. */}
      <div className="flex shrink-0 items-center gap-1">
        {learnStudio && isCatalogProblemPanel ? (
          <Suspense fallback={null}>
            <BriefGuidedToggle itemId={item.id} />
          </Suspense>
        ) : null}
        <NodeHeaderActions className="panel-node-header__actions">
          {!collapsed && showBoardCoach ? (
            <Suspense fallback={null}>
              <BoardCoachStrip />
            </Suspense>
          ) : null}
          {!collapsed && isViz ? (
            <Suspense fallback={null}>
              <HeaderInputSelect />
            </Suspense>
          ) : null}
          {!collapsed && isViz && mode !== 'visualize' ? (
            <Suspense fallback={null}>
              <HeaderPlay />
            </Suspense>
          ) : null}
          {learnStudio && isProblem ? (
            <Suspense fallback={null}>
              <ProblemHeaderActions
                item={item}
                selectedPatternLessonId={selectedPatternLessonId}
                {...(openPatternLesson ? { openPatternLesson } : {})}
                dojoEnabled={dojoEnabled}
              />
            </Suspense>
          ) : null}
          {!collapsed && !learnStudio && !interview ? (
            <Suspense fallback={null}>
              <PanelTraceAction kind={data.kind} onPreview={() => setTracePreviewOpen(true)} />
            </Suspense>
          ) : null}
          <ActionBar actions={actions} />
          {!collapsed && selected && mode === 'visualize' && !locked && canModifyCanvas && (
            <Suspense fallback={null}>
              <PanelHeaderLayoutMenu
                hostId={id}
                {...(data.layoutSlots !== undefined ? { slots: data.layoutSlots } : {})}
              />
            </Suspense>
          )}
          {!collapsed && (isViz || isWorkbench) ? (
            <Suspense fallback={null}>
              <HeaderStep />
            </Suspense>
          ) : null}
        </NodeHeaderActions>
      </div>
    </NodeHeader>
  );
}
