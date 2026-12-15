import { memo, useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  Handle,
  NodeResizer,
  NodeToolbar,
  Position,
  useReactFlow,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';
import {
  useWorkspaceAppearance,
  useWorkspaceChrome,
  useWorkspaceNavigation,
} from '@/store/workspace';
import { cn } from '@/lib/utils/cn';
import { panelAccent } from '@/core/panelAccent';
import { panelNodeChrome } from '@/core/panelNodeChrome';
import { PanelNodeBodySlot } from '@/core/panelNodeRegistry';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { HeaderDensity } from '@/core/panelNodeBodyTypes';
import { channelColor } from '@/lib/canvas/consoleChannels';
import { layoutCap, layoutFixedWidth, sidePanelTabs, VIZ_INPUT_HANDLE } from '../layout/layout';
import { HOST_MIN_HEIGHT, HOST_MIN_WIDTH } from '../layout/layoutSlots';
import { nodeTier } from '@/core/nodeTokens';
import { handleDotClass, portHandleStyle } from '../edges/canvasHandles';
import { panelBorderRadius, panelFill, panelOpacity, panelStroke } from './panelStyle';
import {
  PanelPuzzleChrome,
  PUZZLE_JOINT_DEPTH,
  puzzleHandleId,
  puzzlePath,
  type PuzzleJoint,
  type PuzzleJointKind,
  type PuzzleJointSide,
} from './puzzleChrome';
import { useCanvasStatic } from '../CanvasContext';
import { useFitContentSize } from '../hooks/useFitContentSize';
import { useNodeInViewport } from '../hooks/useNodeInViewport';
import { TransportBar } from '../ui/TransportBarCore';
import { baseNodeSelectedClass, baseNodeSurfaceClass } from '../ui/BaseNode';
import { RESIZE_HANDLE_CLASS, RESIZE_LINE_CLASS } from '../ui/canvasTokens';
import { panelNodePropsAreEqual } from './panelNodePropsAreEqual';

// React Flow re-renders the dragged node on every pointermove (it passes the
// absolute position as props). The body (editor, whiteboard, viz) only depends
// on the props below, so a memo boundary stops position-only renders here.
const MemoPanelNodeBodySlot = memo(PanelNodeBodySlot);

function PanelNodeInner({ id, data, selected, width, height }: NodeProps<PanelFlowNode>) {
  const nodeStyle = data.style;
  const kind = data.kind ?? id;
  const chrome = panelNodeChrome(kind);
  const { dir, present, sidePanelTab, setSidePanelTab, setRightOpen, setRightTab } =
    useWorkspaceChrome();
  const { mode, canvasVariant, problemFocused } = useWorkspaceNavigation();
  const { density, tweaks } = useWorkspaceAppearance();
  const { plugin, item } = useCanvasStatic();
  const isViz = data.kind === 'viz';
  const isWhiteboard = data.kind === 'whiteboard';
  const isProblem = data.kind === 'problem';
  const isWorkbench = data.kind === 'workbench';
  const isCodeLike = !!chrome.codeLike;
  // Learn Studio Brief header uses item.title (see PanelNodeHeader). Workbench
  // still surfaces the active problem name via data.title.
  const headerData = useMemo(
    () => (isWorkbench ? { ...data, title: item.title } : data),
    [isWorkbench, data, item.title],
  );
  const collapsed = !!data.collapsed;
  const locked = !!data.locked;
  const interviewConsole = mode === 'visualize' && canvasVariant === 'interview' && !problemFocused;
  const problemWorkbench =
    mode === 'visualize' && problemFocused && isWorkbench && !interviewConsole;
  const studioDashboard = mode === 'learn';
  // Interview console: rack channel color is the single source of truth so
  // header tint / icon chip / left spine match the dock (ignore stale
  // data.accent from older seeds). Learn Studio keeps panelAccent (Notes
  // stays neutral edge there) and still honors per-node data.accent.
  const kindAccent =
    interviewConsole || problemWorkbench
      ? (channelColor(data.kind) ?? panelAccent(data.kind))
      : panelAccent(data.kind);
  // Learn Studio mosaic cells stay chromatically neutral — kind accents
  // (warn/bad/accent green) used to tint rails, top bars, and selection rings.
  const learningMosaicTile = studioDashboard && !!data.snapFill;
  const accent = learningMosaicTile
    ? 'var(--edge)'
    : panelStroke(nodeStyle, interviewConsole ? kindAccent : (data.accent ?? kindAccent));
  const headerDensity: HeaderDensity =
    interviewConsole || studioDashboard || problemWorkbench
      ? 'ultra'
      : density === 'spacious'
        ? 'spacious'
        : density === 'ultra'
          ? 'ultra'
          : 'compact';
  const maxPanelW = layoutFixedWidth(kind);
  const bodyCap = mode === 'learn' && problemFocused ? undefined : layoutCap(kind);
  const narrowBody = nodeTier(kind) === 'narrow';
  const snapFill =
    (!!data.snapFill && mode === 'visualize') || (!!data.snapFill && studioDashboard);
  // Puzzle ports force connector handles on mosaic tiles that normally hide them,
  // so the studio's jigsaw edges have anchors to land on.
  const puzzlePorts = !!data.puzzlePorts;
  const showTargetHandle = puzzlePorts || (!learningMosaicTile && !chrome.hideTargetHandle);
  const showSourceHandle = puzzlePorts || (!learningMosaicTile && !chrome.hideSourceHandle);
  const hasLayoutHost = !!data.layoutSlots?.some(Boolean);
  const layoutHostMode = mode === 'visualize' && (!!data.layoutHost || hasLayoutHost);
  const isSlottedChild = data.slotIndex != null && mode === 'visualize';
  const fitMaxH = !snapFill && !collapsed && data.fitMaxH != null ? data.fitMaxH : undefined;
  const panelRef = useFitContentSize(
    id,
    kind,
    collapsed,
    !snapFill && !layoutHostMode && !isSlottedChild,
    fitMaxH,
  );
  const inViewport = useNodeInViewport(id);
  const renderHeavyBody = inViewport || selected || collapsed;
  const [showBigO, setShowBigO] = useState(false);
  const { setNodes } = useReactFlow();

  useEffect(() => {
    const want = !locked && !(studioDashboard && collapsed);
    setNodes((nds) => {
      const target = nds.find((n) => n.id === id);
      if (!target || target.draggable === want) return nds;
      return nds.map((n) => (n.id === id ? { ...n, draggable: want } : n));
    });
  }, [collapsed, id, locked, setNodes, studioDashboard]);

  // Handle positions depend on collapse / direction / mode — recompute internals
  // so edges stay anchored after those change.
  const updateNodeInternals = useUpdateNodeInternals();
  const puzzleJointKey = (data.puzzleJoints ?? [])
    .map((j) => `${j.side}:${j.kind}:${j.offset}`)
    .join('|');
  useEffect(() => {
    updateNodeInternals(id);
  }, [
    collapsed,
    dir,
    mode,
    id,
    puzzleJointKey,
    data.flowAxis,
    data.puzzleSeam,
    data.puzzleSeamOffset,
    updateNodeInternals,
  ]);

  const sideTabs = useMemo(() => sidePanelTabs(plugin, mode), [plugin, mode]);
  const sideOpen = sidePanelTab != null && sideTabs.some((t) => t.id === sidePanelTab);
  const toggleSide = useCallback(() => {
    if (sideOpen) setSidePanelTab(null);
    else {
      setSidePanelTab(sideTabs[0]?.id ?? null);
      setRightOpen(true);
      setRightTab('analysis');
    }
  }, [sideOpen, sideTabs, setSidePanelTab, setRightOpen, setRightTab]);
  const isQuiz = data.kind === 'quiz';
  const showSideToggle =
    sideTabs.length > 0 && (isWorkbench || isProblem || isViz || isCodeLike || isQuiz);
  const sideLabel = sideTabs[0]?.label ?? 'panel';
  const learnFlowAxis = data.flowAxis ?? 'TB';
  const targetPos =
    mode === 'visualize'
      ? Position.Left
      : mode === 'learn'
        ? learnFlowAxis === 'LR'
          ? Position.Left
          : Position.Top
        : dir === 'LR'
          ? Position.Left
          : Position.Top;
  const sourcePos =
    mode === 'visualize'
      ? Position.Right
      : mode === 'learn'
        ? learnFlowAxis === 'LR'
          ? Position.Right
          : Position.Bottom
        : dir === 'LR'
          ? Position.Right
          : Position.Bottom;
  const handleCls = handleDotClass;

  const positionToSide = (position: Position): PuzzleJointSide =>
    position === Position.Left
      ? 'left'
      : position === Position.Right
        ? 'right'
        : position === Position.Top
          ? 'top'
          : 'bottom';
  const sideToPosition = (side: PuzzleJointSide): Position =>
    side === 'left'
      ? Position.Left
      : side === 'right'
        ? Position.Right
        : side === 'top'
          ? Position.Top
          : Position.Bottom;
  // Keep the joint clear of the rounded corners; linked nodes receive the same
  // seam offset so knob and socket face each other across the gutter.
  const JOINT_MARGIN = 44;
  const clampJointOffset = (offset: number, span: number) =>
    span < JOINT_MARGIN * 2
      ? span / 2
      : Math.min(Math.max(offset, JOINT_MARGIN), span - JOINT_MARGIN);
  // Jigsaw chrome: explicit multi-joints win; otherwise a singular seam on the
  // flow-axis source (tab) / target (socket) side. Needs measured geometry.
  const explicitJoints = data.puzzleJoints;
  const puzzleSeam = data.puzzleSeam;
  const useExplicitJoints = !!(explicitJoints && explicitJoints.length > 0);
  const puzzleActive =
    !collapsed &&
    width != null &&
    width > 0 &&
    height != null &&
    height > 0 &&
    (useExplicitJoints || !!puzzleSeam);
  const puzzleJoints: PuzzleJoint[] = (() => {
    if (!puzzleActive) return [];
    if (useExplicitJoints) {
      return explicitJoints!.map((joint) => {
        const span = joint.side === 'left' || joint.side === 'right' ? height! : width!;
        return {
          side: joint.side as PuzzleJointSide,
          kind: joint.kind as PuzzleJointKind,
          offset: clampJointOffset(joint.offset, span),
        };
      });
    }
    const seamSide = positionToSide(puzzleSeam === 'tab' ? sourcePos : targetPos);
    const seamSpan = seamSide === 'left' || seamSide === 'right' ? height! : width!;
    return [
      {
        side: seamSide,
        kind: puzzleSeam!,
        offset: clampJointOffset(data.puzzleSeamOffset ?? seamSpan / 2, seamSpan),
      },
    ];
  })();
  // Resolved joints (explicit or legacy seam) as a content key so the path is
  // only rebuilt when geometry or joints actually change, not every render.
  const resolvedJointKey = puzzleJoints.map((j) => `${j.side}:${j.kind}:${j.offset}`).join('|');
  const puzzleClip = useMemo(
    () =>
      puzzleActive
        ? puzzlePath(
            width!,
            height!,
            resolvedJointKey.split('|').map((s) => {
              const [side, kind, offset] = s.split(':');
              return {
                side: side as PuzzleJointSide,
                kind: kind as PuzzleJointKind,
                offset: Number(offset),
              };
            }),
          )
        : null,
    [puzzleActive, width, height, resolvedJointKey],
  );
  /** Legacy singular-seam handle — moved to the joint, offset to the knob tip / socket mouth. */
  const legacySeam = !useExplicitJoints && puzzleJoints[0] ? puzzleJoints[0] : null;
  const seamHandle = legacySeam ? (legacySeam.kind === 'tab' ? 'source' : 'target') : null;
  const seamHandleStyle = (handle: 'source' | 'target'): CSSProperties => {
    if (!legacySeam || seamHandle !== handle) return {};
    const along =
      legacySeam.side === 'left' || legacySeam.side === 'right'
        ? { top: legacySeam.offset }
        : { left: legacySeam.offset };
    return {
      ...along,
      ['--node-handle-offset' as string]:
        legacySeam.kind === 'tab' ? `${PUZZLE_JOINT_DEPTH + 4}px` : '2px',
    };
  };
  const namedJointHandleStyle = (joint: PuzzleJoint): CSSProperties => {
    const along =
      joint.side === 'left' || joint.side === 'right'
        ? { top: joint.offset }
        : { left: joint.offset };
    return {
      ...along,
      ['--node-handle-offset' as string]:
        joint.kind === 'tab' ? `${PUZZLE_JOINT_DEPTH + 4}px` : '2px',
    };
  };
  // Dock pop: a short scale pulse whenever the layout bumps puzzlePulse
  // (a piece just snapped home).
  const puzzlePulse = data.puzzlePulse;
  const [puzzlePop, setPuzzlePop] = useState(false);
  /** Keep studio resize chrome opaque while a drag is in flight (hover may leave). */
  const [resizing, setResizing] = useState(false);
  useEffect(() => {
    if (!puzzlePulse) return;
    setPuzzlePop(true);
    const timer = window.setTimeout(() => setPuzzlePop(false), 500);
    return () => window.clearTimeout(timer);
  }, [puzzlePulse]);

  const isCollabCode = data.kind === 'collab-code';
  const vizCanvas = isViz && mode === 'visualize';
  const boardCanvas = isWhiteboard && mode === 'visualize';
  const showNodeTransport = vizCanvas && (present || tweaks.controls);
  const visualizeFlush =
    mode === 'visualize' && (isWorkbench || isProblem || isViz || isCodeLike || isWhiteboard);
  /** Board/code cells fill edge-to-edge — no horizontal body gutters. */
  const flushCanvasCell = snapFill && (isWhiteboard || isCollabCode);
  const flushBody =
    vizCanvas ||
    boardCanvas ||
    flushCanvasCell ||
    (mode === 'visualize' && (isProblem || isWorkbench));
  const contentSized = !!chrome.contentSized;
  const bodyFlex = !contentSized && !!(chrome.bodyFlex || chrome.codeLike);
  const bodyFlushX = flushCanvasCell || (studioDashboard && snapFill) || problemWorkbench;
  // Headers bleed past this inset so their band spans the card edge to edge.
  const bodyPadX = bodyFlushX
    ? '0px'
    : !visualizeFlush && (interviewConsole || studioDashboard)
      ? '0.5rem'
      : 'var(--node-px, 0.75rem)';

  const onToggleBigO = useCallback(() => setShowBigO((v) => !v), []);
  const headerProps = useMemo(
    () => ({
      id,
      data: headerData,
      accent,
      selected,
      collapsed,
      density: headerDensity,
      mode,
      showBigO,
      onToggleBigO,
      sideOpen,
      sideLabel,
      onToggleSide: toggleSide,
      showSideToggle,
    }),
    [
      id,
      headerData,
      accent,
      selected,
      collapsed,
      headerDensity,
      mode,
      showBigO,
      onToggleBigO,
      sideOpen,
      sideLabel,
      toggleSide,
      showSideToggle,
    ],
  );

  return (
    <>
      {showNodeTransport && (
        <NodeToolbar
          nodeId={id}
          position={Position.Top}
          offset={12}
          isVisible={selected && !collapsed}
          className="nowheel nodrag"
        >
          <TransportBar />
        </NodeToolbar>
      )}
      <div
        ref={panelRef}
        data-panel-kind={kind}
        className={cn(
          'panel-node flex flex-col overflow-visible',
          baseNodeSurfaceClass,
          selected && baseNodeSelectedClass,
          snapFill || problemWorkbench ? 'h-full min-h-0' : 'h-auto',
          hasLayoutHost && 'min-h-0',
          layoutHostMode && 'overflow-visible',
          isSlottedChild && 'overflow-hidden',
          isCodeLike && !collapsed && !contentSized && 'min-h-0 flex-1',
          // snapFill cells are viewport-sized — never fight them with chrome min-heights
          chrome.panelMinClass && !collapsed && !snapFill && chrome.panelMinClass,
          'w-full',
          selected && 'selected',
          (interviewConsole || studioDashboard) && 'panel-node--console',
          interviewConsole && 'panel-node--interview',
          problemWorkbench && 'panel-node--dock',
          studioDashboard && 'panel-node--studio',
          studioDashboard && !locked && 'panel-node--arrangeable',
          learningMosaicTile && 'panel-node--mosaic-neutral',
          flushCanvasCell && 'panel-node--flush-canvas',
          // Interview / freeform canvases dim locked cards; Learn Studio mosaic
          // stays opaque so full-bleed stages read as one continuous surface.
          locked && !studioDashboard && !nodeStyle?.opacity && 'opacity-95',
          // No root overflow clipping for capped panels: the body wrapper does
          // the clipping, and root overflow would amputate handles, resizer
          // controls, and the outward puzzle knob.
          puzzleActive && 'panel-node--puzzle isolate',
          puzzleActive && puzzlePop && 'panel-node--puzzle-pop',
          resizing && 'panel-node--resizing',
        )}
        style={{
          ['--panel-accent' as string]: accent,
          borderRadius: panelBorderRadius(nodeStyle?.corners),
          // Clip the body only — root clip would amputate the chrome stroke
          // (outer half) and hide the bottom lock edge under flush content.
          ...(fitMaxH != null ? { maxHeight: fitMaxH } : {}),
          opacity: nodeStyle?.opacity != null ? panelOpacity(nodeStyle) : locked ? 0.95 : undefined,
          // SVG fill owns the silhouette; a rectangular root fill would show in sockets.
          backgroundColor: puzzleActive ? 'transparent' : panelFill(nodeStyle),
          ...(width != null
            ? { width: Math.max(width, layoutHostMode ? HOST_MIN_WIDTH : 0) }
            : layoutHostMode
              ? { width: HOST_MIN_WIDTH }
              : {}),
          ...(snapFill && height != null ? { height, minHeight: height } : {}),
          ...(layoutHostMode && !snapFill
            ? { height: Math.max(height ?? 0, HOST_MIN_HEIGHT), minHeight: HOST_MIN_HEIGHT }
            : {}),
        }}
      >
        {puzzleActive && (
          <PanelPuzzleChrome
            width={width!}
            height={height!}
            joints={puzzleJoints}
            parted={!!data.puzzleParted}
          />
        )}
        {puzzleActive &&
          !locked &&
          puzzleJoints.map((joint) => {
            // Localize the pull-apart grip to the joint so the rest of the edge
            // stays free for NodeResizer (full-side strips used to eat the seam).
            const along =
              joint.side === 'left' || joint.side === 'right'
                ? { top: joint.offset, height: 64, transform: 'translateY(-50%)' }
                : { left: joint.offset, width: 64, transform: 'translateX(-50%)' };
            return (
              <div
                key={`${joint.side}-${joint.kind}-${joint.offset}`}
                className={cn('puzzle-grip', 'puzzle-grip--joint', `puzzle-grip--${joint.side}`)}
                style={along}
                title="Drag to pull the piece apart"
                aria-hidden
              />
            );
          })}
        {!collapsed && !locked && (
          <NodeResizer
            color={learningMosaicTile ? 'var(--ink3)' : 'var(--accent)'}
            // Learn Studio: resize only in Arrange (unlocked). Locked stages stay
            // end-to-end and fixed across Understand → Run.
            isVisible={studioDashboard || selected}
            onResizeStart={() => setResizing(true)}
            onResizeEnd={() => setResizing(false)}
            {...(maxPanelW != null ? { maxWidth: maxPanelW } : {})}
            {...(studioDashboard ? { minWidth: 220, minHeight: 120 } : {})}
            lineClassName={cn(
              RESIZE_LINE_CLASS,
              studioDashboard && 'studio-node-resize-line',
              resizing && 'is-resizing',
            )}
            handleClassName={cn(
              RESIZE_HANDLE_CLASS,
              learningMosaicTile ? '!border-edge' : '!border-accent',
              studioDashboard && 'studio-node-resize-handle',
              resizing && 'is-resizing',
            )}
          />
        )}

        <div
          // @xyflow/react hardcodes role="application" on its own wrapper after the
          // prop spread, so the stage's role fix can't reach in here. Only
          // document/article restore browse mode for the card's prose.
          role={interviewConsole ? 'document' : undefined}
          className={cn(
            'panel-node__body relative z-0 flex min-h-0 flex-col rounded-[inherit] px-[var(--panel-body-px)]',
            !renderHeavyBody && 'panel-node__body--deferred',
            bodyFlushX
              ? 'gap-0 pb-0'
              : visualizeFlush
                ? 'gap-0'
                : interviewConsole || studioDashboard
                  ? 'gap-0 pb-2'
                  : 'gap-[var(--node-gap,0.5rem)] pb-[var(--node-py,0.5625rem)]',
            bodyFlex && !collapsed && 'min-h-0 flex-1 overflow-hidden',
            chrome.bodyMinClass &&
              !collapsed &&
              !snapFill &&
              `${chrome.bodyMinClass} flex-1 overflow-hidden`,
            (snapFill || collapsed) && 'min-h-0 flex-1 overflow-hidden',
            fitMaxH != null && 'min-h-0 overflow-hidden',
            layoutHostMode && !collapsed && 'min-h-0 flex-1 overflow-visible',
            contentSized && !collapsed && !snapFill && 'overflow-visible',
            !contentSized &&
              !vizCanvas &&
              !boardCanvas &&
              !snapFill &&
              !layoutHostMode &&
              'overflow-hidden',
          )}
          style={{
            ['--panel-body-px' as string]: bodyPadX,
            ...(puzzleClip ? { clipPath: `path('${puzzleClip}')` } : {}),
          }}
        >
          {!renderHeavyBody ? (
            <div className="min-h-[3rem] flex-1 rounded-[inherit] bg-panel2/20" aria-hidden />
          ) : (
            <MemoPanelNodeBodySlot
              id={id}
              data={data}
              headerProps={headerProps}
              headerDensity={headerDensity}
              flushBody={flushBody}
              vizCanvas={vizCanvas}
              boardCanvas={boardCanvas}
              narrowBody={narrowBody}
              {...(bodyCap != null ? { bodyCap } : {})}
              showBigO={showBigO}
              onBigOOpenChange={setShowBigO}
              collapsed={collapsed}
              {...(layoutHostMode ? { layoutHostMode } : {})}
            />
          )}
        </div>

        {vizCanvas ? (
          <Handle
            id={VIZ_INPUT_HANDLE}
            type="target"
            position={targetPos}
            className={handleCls}
            style={portHandleStyle(targetPos)}
          />
        ) : useExplicitJoints ? (
          puzzleJoints.map((joint) => (
            <Handle
              key={puzzleHandleId(joint.kind, joint.side)}
              id={puzzleHandleId(joint.kind, joint.side)}
              type={joint.kind === 'tab' ? 'source' : 'target'}
              position={sideToPosition(joint.side)}
              className={cn(handleCls, 'puzzle-anchor')}
              style={{
                ...portHandleStyle(sideToPosition(joint.side)),
                ...namedJointHandleStyle(joint),
              }}
            />
          ))
        ) : (
          showTargetHandle && (
            <Handle
              type="target"
              position={targetPos}
              className={cn(handleCls, puzzlePorts && 'puzzle-anchor')}
              style={{ ...portHandleStyle(targetPos), ...seamHandleStyle('target') }}
            />
          )
        )}

        {!collapsed && !useExplicitJoints && showSourceHandle && (
          <Handle
            type="source"
            position={sourcePos}
            className={cn(handleCls, puzzlePorts && 'puzzle-anchor')}
            style={{ ...portHandleStyle(sourcePos), ...seamHandleStyle('source') }}
          />
        )}
      </div>
    </>
  );
}

export const PanelNode = memo(PanelNodeInner, panelNodePropsAreEqual);
