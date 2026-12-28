import { Suspense, type ReactNode } from 'react';
import {
  ChevronsDownUpIcon,
  CrosshairIcon,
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
} from '@/components/shared/nodeui';
import { useCanvasActions } from '@/lib/canvas/canvasActions';
import { useCanvasStatic } from '@/lib/canvas/canvasContext';
import { NodeHeader, NodeHeaderActions, NodeHeaderTitle } from './NodeHeader';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useBoard } from '@/surfaces/collaboration/board';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';
import type { PanelFlowNode, PanelNodeData } from '@/lib/canvas/panelFlowTypes';
import { panelAccent } from '@/components/shared/nodeui/panelIcons';
import { isConceptCourse } from '@/lib/canvas/conceptCourse';
import { useDesignHybridHidesTransport } from '@/shell/design/designHybridState';
import { cn } from '@/lib/utils/cn';
import { StudioBadge, StudioMetaLabel } from '@/shell/studioPrimitives';
import { STUDIO_CHANNEL_META } from '@/shell/studioChrome';
import { useStudioCanvasToolsApi } from '@/surfaces/learning/learn/studio/chrome/studioCanvasToolsStore';
import { useCodeStudioContentOptional } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  ActionBar,
  BoardCoachStrip,
  BriefGuidedToggle,
  CONSOLE_META,
  CONSOLE_TITLE,
  HeaderInputSelect,
  HeaderPlay,
  HeaderStep,
  PanelHeaderLayoutMenu,
  PanelNodePresence,
  PanelTraceAction,
  ProblemHeaderActions,
  ProblemHeaderMeta,
  ProblemVerifiedBadge,
  VIEW_ONLY_ACTIONS,
  headerKindIcon,
  type NodeAction,
} from './PanelNodeHeaderParts';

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
                    title: 'Add Build panel · structure',
                    icon: <PuzzleIcon className={nodeIconGlyph} />,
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
