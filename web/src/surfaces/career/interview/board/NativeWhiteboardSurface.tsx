import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import {
  SKETCH_WIDTH,
  buildArrowPoints,
  resolveStrokeIndexes,
  decodeStrokesReusing,
  encodeStroke,
  sameStrokeList,
  singleStrokeBounds,
  sketchViewHeight,
  strokePath,
  migrateLegacyWhiteboardPayload,
  type SketchMode,
  type SketchStroke,
} from './ideaSketchStrokes';
import {
  encodeSystemElements,
  hasSystemNodeAnnotations,
  SystemElementsLayer,
  SystemPanel,
  MAX_LABEL_LENGTH,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
} from './ideaSystemPrimitives';
import type { SystemDesignTemplateVersionId } from './ideaSystemTemplates';
import {
  analyzeSystemArchitecture,
  SystemArchitectureLinterPopover,
  SystemDeepThoughtsDrawer,
  SystemQuickInsertPalette,
  SystemStudioTopBar,
  type SketchGridMode,
} from './SystemDesignStudioTools';
import { EMPTY_SET, StrokeLayer, StrokeShape } from './whiteboard/WhiteboardChrome';
import {
  DEFAULT_PREFS,
  SKETCH_HIGHLIGHT_COLORS,
  SKETCH_PEN_COLORS,
  type PenPrefs,
} from './whiteboard/whiteboardPrefs';
import { applyLiveElementTransform } from './whiteboard/whiteboardSystemActions';
import {
  UNDO_COALESCE_MS,
  mergePendingWhiteboard,
  whiteboardPayload,
  whiteboardUndoStep,
  type CollaboratorPointer,
  type WhiteboardLists,
  type WhiteboardUndoStep,
} from './whiteboard/nativeWhiteboardModel';
import {
  CollaboratorsOverlay,
  NativeAnnotationPopovers,
  NativeInlineLabelEditor,
  NativePenToolbar,
  NativeSelectionHud,
  StrokeSelectionOverlay,
} from './whiteboard/NativeWhiteboardOverlays';
import { useNativeWhiteboardStudioActions } from './whiteboard/useNativeWhiteboardStudioActions';
import { useNativeWhiteboardPointer } from './whiteboard/useNativeWhiteboardPointer';
import { useNativeWhiteboardDrawing } from './whiteboard/useNativeWhiteboardDrawing';
import { useNativeWhiteboardKeyboard } from './whiteboard/useNativeWhiteboardKeyboard';
import './idea-node-sketch.css';

export interface NativeWhiteboardSurfaceProps {
  readonly className?: string;
  readonly dark?: boolean;
  readonly readOnly?: boolean;
  readonly isCollaborating?: boolean;
  readonly initialData?: WhiteboardPayload | Partial<WhiteboardPayload>;
  /**
   * Monotonic revision — bump to apply `initialData` as a remote update.
   * Without it, `initialData` seeds the surface once (remount with a `key` to
   * replace it): a new object each render must not reset unsent edits.
   */
  readonly remoteRev?: number;
  /** Apply the remote scroll/zoom (follow-me). */
  readonly applyRemoteViewport?: boolean;
  readonly collaborators?: Map<string, CollaboratorPointer>;
  readonly currentUserName?: string | undefined;
  readonly onChange?: (payload: WhiteboardPayload) => void;
  readonly onPointerUpdate?: (payload: {
    readonly pointer: { readonly x: number; readonly y: number };
    readonly button: 'up' | 'down';
  }) => void;
  readonly flushOnUnmount?: boolean;
}

export function NativeWhiteboardSurface({
  className,
  dark: _dark = true,
  readOnly = false,
  isCollaborating: _isCollaborating = false,
  initialData,
  remoteRev,
  collaborators,
  currentUserName,
  onChange,
  onPointerUpdate,
  flushOnUnmount = false,
}: NativeWhiteboardSurfaceProps) {
  const [prefs, setPrefsState] = useState<PenPrefs>(DEFAULT_PREFS);
  const drawing = prefs.tool !== 'select' && !readOnly;

  // One migration seeds both lists and the remote base, so they agree.
  const [initial] = useState(() =>
    initialData ? migrateLegacyWhiteboardPayload(initialData) : { strokes: [], sysElements: [] },
  );
  const [rawStrokes, setRawStrokes] = useState<string[]>(initial.strokes);
  const [sysElements, setSysElements] = useState<SystemDesignElement[]>(initial.sysElements);

  const [undoStack, setUndoStack] = useState<WhiteboardUndoStep[]>([]);
  // The board each local edit is measured against (its undo step): this
  // render's lists, or the last edit's when two land before a render.
  const boardRef = useRef<WhiteboardLists>(initial);
  boardRef.current = { strokes: rawStrokes, sysElements };
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedStrokeIdx, setSelectedStrokeIdx] = useState<number | null>(null);
  const [liveStrokeOverride, setLiveStrokeOverride] = useState<{
    index: number;
    stroke: SketchStroke;
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState('');
  const [activeNoteElementId, setActiveNoteElementId] = useState<string | null>(null);
  const [hoveredElementId, setHoveredElementId] = useState<string | null>(null);
  const [notesOverviewOpen, setNotesOverviewOpen] = useState(false);
  const [compactBar, setCompactBar] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [activeTemplateVersion, setActiveTemplateVersion] =
    useState<SystemDesignTemplateVersionId>('v3');
  const [savedVersions, setSavedVersions] = useState<SystemCanvasVersionSnapshot[]>([]);
  const [activeSavedVersionId, setActiveSavedVersionId] = useState<string | null>(null);
  const [deepThoughtsOpen, setDeepThoughtsOpen] = useState(false);
  const [linterOpen, setLinterOpen] = useState(false);
  const [trafficSimActive, setTrafficSimActive] = useState(false);
  const [chaosModeActive, setChaosModeActive] = useState(false);
  const [chaosFaultIds, setChaosFaultIds] = useState<ReadonlySet<string>>(() => new Set());
  const [quickInsertOpen, setQuickInsertOpen] = useState(false);
  const [gridMode, setGridMode] = useState<SketchGridMode>('dots');

  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [canvasDimensions, setCanvasDimensions] = useState<{ width: number; height: number }>({
    width: 1000,
    height: 722,
  });

  const viewHeight = useMemo(
    () => sketchViewHeight(canvasDimensions.width, canvasDimensions.height),
    [canvasDimensions.width, canvasDimensions.height],
  );

  // ResizeObserver on canvas container
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setCanvasDimensions({ width, height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lastAppliedRev = useRef<number | undefined>(remoteRev);
  // The last remote state applied; local edits not yet sent are the diff
  // between it and the pending payload.
  const remoteBaseRef = useRef(initial);

  // Debounced change emission to parent. Callers often pass an inline
  // onChange, so it is read through a ref: an identity change must not cancel
  // the pending write.
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPayloadRef = useRef<WhiteboardPayload | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const flushOnUnmountRef = useRef(flushOnUnmount);
  flushOnUnmountRef.current = flushOnUnmount;
  const hasOnChange = Boolean(onChange);

  // Synchronize incoming initialData or remote revisions
  useEffect(() => {
    if (initialData === undefined || remoteRev === undefined) return;
    if (remoteRev === lastAppliedRev.current) return;
    lastAppliedRev.current = remoteRev;

    const migrated = migrateLegacyWhiteboardPayload(initialData);
    const pending = pendingPayloadRef.current;
    const merged = pending
      ? mergePendingWhiteboard(
          remoteBaseRef.current,
          { strokes: pending.strokes ?? [], sysElements: pending.sysElements ?? [] },
          migrated,
        )
      : migrated;
    remoteBaseRef.current = migrated;
    if (pending) {
      pendingPayloadRef.current = whiteboardPayload(merged.strokes, merged.sysElements);
    }
    // A selected stroke is followed by value: the peer's edit may have shifted
    // the list under it (or removed it).
    const shown = boardRef.current.strokes;
    setSelectedStrokeIdx((index) => {
      const value = index === null ? undefined : shown[index];
      if (index === null || value === undefined) return null;
      return resolveStrokeIndexes(merged.strokes, [{ index, value }])[0] ?? null;
    });
    boardRef.current = merged;
    setRawStrokes((prev) => (sameStrokeList(prev, merged.strokes) ? prev : merged.strokes));
    setSysElements((prev) => {
      if (
        prev.length === merged.sysElements.length &&
        encodeSystemElements(prev) === encodeSystemElements(merged.sysElements)
      ) {
        return prev;
      }
      return merged.sysElements;
    });
  }, [initialData, remoteRev]);

  const emitChange = useCallback(
    (
      nextStrokes: string[],
      nextElements: SystemDesignElement[],
      /** false: not an undo step (undo itself); a key: coalesce with the last step under it. */
      record: boolean | string = true,
    ) => {
      const next = { strokes: nextStrokes, sysElements: nextElements };
      const step = record === false ? null : whiteboardUndoStep(boardRef.current, next);
      boardRef.current = next;
      if (step) {
        const key = typeof record === 'string' ? record : null;
        const at = Date.now();
        setUndoStack((stack) => {
          const top = stack[stack.length - 1];
          if (key && top?.key === key && at - top.at < UNDO_COALESCE_MS)
            return [...stack.slice(0, -1), { ...top, at }];
          return [...stack, { ...step, key, at }];
        });
      }
      if (!hasOnChange) return;
      pendingPayloadRef.current = whiteboardPayload(nextStrokes, nextElements);
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(() => {
        const flushed = pendingPayloadRef.current;
        if (flushed) {
          onChangeRef.current?.(flushed);
          remoteBaseRef.current = {
            strokes: flushed.strokes ?? [],
            sysElements: flushed.sysElements ?? [],
          };
          pendingPayloadRef.current = null;
        }
      }, 150);
    },
    [hasOnChange],
  );

  useEffect(() => {
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      if (flushOnUnmountRef.current && pendingPayloadRef.current) {
        onChangeRef.current?.(pendingPayloadRef.current);
        pendingPayloadRef.current = null;
      }
    };
  }, []);

  // Decode strokes
  const decodedRef = useRef<ReadonlyMap<string, SketchStroke | null>>(new Map());
  const strokes = useMemo(() => {
    const next = decodeStrokesReusing(rawStrokes, decodedRef.current);
    decodedRef.current = next.byValue;
    return next.strokes;
  }, [rawStrokes]);

  const displayStrokes = useMemo(() => {
    if (!liveStrokeOverride) return strokes;
    return strokes.map((s, idx) =>
      idx === liveStrokeOverride.index ? liveStrokeOverride.stroke : s,
    );
  }, [strokes, liveStrokeOverride]);

  const selectedStrokeBounds = useMemo(() => {
    if (selectedStrokeIdx === null) return null;
    const stroke = displayStrokes[selectedStrokeIdx];
    return stroke ? singleStrokeBounds(stroke) : null;
  }, [selectedStrokeIdx, displayStrokes]);

  const selectedStrokeIndices = useMemo(
    () => (selectedStrokeIdx !== null ? new Set([selectedStrokeIdx]) : EMPTY_SET),
    [selectedStrokeIdx],
  );

  const {
    liveMoving,
    liveResizing,
    liveConnecting,
    snapGuides,
    handleElementPointerDown,
    handleResizePointerDown,
    handleConnectPointerDown,
    handleStrokeResizePointerDown,
    handleCanvasWrapPointerMove,
    handleCanvasWrapPointerUp,
    handleCanvasWrapPointerCancel,
  } = useNativeWhiteboardPointer({
    readOnly,
    drawing,
    viewHeight,
    canvasWrapRef,
    sysElements,
    rawStrokes,
    strokes,
    selectedStrokeIdx,
    prefs,
    setSysElements,
    setRawStrokes,
    setSelectedStrokeIdx,
    setLiveStrokeOverride,
    emitChange,
  });

  const {
    handleSaveVersionSnapshot,
    handleRestoreVersionSnapshot,
    handleApplyLintFix,
    handleApplyAllLintFixes,
    handleAutoLayout,
    handleInjectFault,
    handleStepSelectedReplicas,
    handleToggleSelectedLock,
    handleCycleGridMode,
    handleAddPrimitive,
    handlePinCapacityCard,
    handleApplyTemplate,
    handleDragOver,
    handleDrop,
    handleUpdateElementNote,
  } = useNativeWhiteboardStudioActions({
    readOnly,
    viewHeight,
    canvasWrapRef,
    sysElements,
    rawStrokes,
    savedVersions,
    activeSavedVersionId,
    selectedElementId,
    setSysElements,
    setRawStrokes,
    setSavedVersions,
    setActiveSavedVersionId,
    setActiveTemplateId,
    setActiveTemplateVersion,
    setChaosFaultIds,
    setLinterOpen,
    setGridMode,
    setSelectedElementId,
    setSelectedStrokeIdx,
    setPrefsState,
    emitChange,
  });

  const { selectBox, live, erasing, onPointerDown, onPointerMove, onPointerUp, onPointerCancel } =
    useNativeWhiteboardDrawing({
      readOnly,
      viewHeight,
      prefs,
      sysElements,
      rawStrokes,
      strokes,
      setPrefsState,
      setSysElements,
      setRawStrokes,
      setSelectedElementId,
      setSelectedStrokeIdx,
      setEditingId,
      setEditingLabel,
      setLiveStrokeOverride,
      onPointerUpdate,
      emitChange,
    });

  const {
    confirmingClear,
    handleDuplicateSelection,
    handleDeleteSelection,
    handleUndo,
    handleClear,
  } = useNativeWhiteboardKeyboard({
    readOnly,
    drawing,
    viewHeight,
    rootRef,
    sysElements,
    rawStrokes,
    strokes,
    undoStack,
    selectedElementId,
    selectedStrokeIdx,
    activeNoteElementId,
    setPrefsState,
    setSysElements,
    setRawStrokes,
    setUndoStack,
    setSelectedElementId,
    setSelectedStrokeIdx,
    setActiveNoteElementId,
    setQuickInsertOpen,
    emitChange,
  });

  // Display elements combining committed elements and live transform
  const transformedElements = useMemo(
    () => applyLiveElementTransform(sysElements, liveMoving, liveResizing),
    [sysElements, liveMoving, liveResizing],
  );

  // A simulated fault is shown (and linted) as a down node on this screen
  // only; it is never written to the shared diagram.
  const withFaults = useCallback(
    (elements: SystemDesignElement[]) =>
      chaosFaultIds.size === 0
        ? elements
        : elements.map((el) =>
            chaosFaultIds.has(el.id) ? { ...el, status: 'down' as const } : el,
          ),
    [chaosFaultIds],
  );
  const displayElements = useMemo(
    () => withFaults(transformedElements),
    [withFaults, transformedElements],
  );
  // The analysis reads the committed diagram: a drag or resize frame moves a
  // node without re-running the linter (here and in the studio bar).
  const analysedElements = useMemo(() => withFaults(sysElements), [withFaults, sysElements]);

  const architectureTelemetry = useMemo(
    () => analyzeSystemArchitecture(analysedElements),
    [analysedElements],
  );

  // Double click label edit commit
  const handleLabelCommit = useCallback(() => {
    if (!editingId) return;
    const trimmed = editingLabel.trim().slice(0, MAX_LABEL_LENGTH);
    const next = sysElements.map((el) => (el.id === editingId ? { ...el, label: trimmed } : el));
    setSysElements(next);
    setEditingId(null);
    setEditingLabel('');
    emitChange(rawStrokes, next);
  }, [editingId, editingLabel, sysElements, rawStrokes, emitChange]);

  const handleLabelCancel = useCallback(() => {
    setEditingId(null);
    setEditingLabel('');
  }, []);

  const inkMode: SketchMode | null =
    prefs.tool === 'select' || prefs.tool === 'eraser' || prefs.tool === 'text'
      ? null
      : prefs.tool === 'highlight'
        ? 'highlight'
        : 'pen';
  const palette = inkMode === 'highlight' ? SKETCH_HIGHLIGHT_COLORS : SKETCH_PEN_COLORS;
  const activeColor = inkMode === 'highlight' ? prefs.highlight : prefs.pen;

  return (
    <div
      ref={rootRef}
      // Focusable so keyboard shortcuts can be scoped to the surface the
      // user last touched (an SVG click otherwise leaves focus on <body>).
      tabIndex={-1}
      onPointerDownCapture={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, select, button, [contenteditable="true"]')) return;
        rootRef.current?.focus({ preventScroll: true });
      }}
      className={cn(
        'native-whiteboard-surface idea-sketch relative flex h-full w-full select-none overflow-hidden bg-[var(--canvas)] outline-none',
        className,
      )}
    >
      {/* 1. Left System Architecture Primitives Panel */}
      {!readOnly && (
        <div className="idea-sketch__system-panel-container h-full flex-none">
          <SystemPanel
            onAddPrimitive={handleAddPrimitive}
            onApplyTemplate={handleApplyTemplate}
            activeTemplateId={activeTemplateId}
            activeTemplateVersion={activeTemplateVersion}
          />
        </div>
      )}

      {/* 2. Main Canvas Surface Area */}
      <div
        ref={canvasWrapRef}
        className="relative flex min-h-0 flex-1 flex-col overflow-hidden"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onPointerMove={handleCanvasWrapPointerMove}
        onPointerUp={handleCanvasWrapPointerUp}
        onPointerCancel={handleCanvasWrapPointerCancel}
      >
        {/* SVG Drawing & System Architecture Elements Canvas */}
        <svg
          className="idea-sketch-canvas idea-whiteboard-canvas h-full w-full touch-none"
          viewBox={`0 0 ${SKETCH_WIDTH} ${viewHeight}`}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
        >
          <defs>
            <pattern id="native-wb-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="currentColor" opacity="0.12" />
            </pattern>
          </defs>

          {/* Dot Grid Layer */}
          <rect width="100%" height="100%" fill="url(#native-wb-grid)" pointerEvents="none" />

          {/* Committed Drawing Strokes */}
          <StrokeLayer
            strokes={displayStrokes}
            erasing={erasing}
            selectedIndices={selectedStrokeIndices}
          />

          {/* Selected Stroke Bounding Box & 4-Corner Resize Handles */}
          {selectedStrokeBounds && !drawing && (
            <StrokeSelectionOverlay
              bounds={selectedStrokeBounds}
              readOnly={readOnly}
              onHandlePointerDown={handleStrokeResizePointerDown}
            />
          )}

          {/* In-Flight Live Drawing Stroke */}
          {live && <StrokeShape stroke={live} erasing={false} />}

          {/* System Design Elements Layer with Transparent Drawing Mode Pass-through */}
          <g
            className="idea-sketch__elements-container"
            style={{ pointerEvents: drawing ? 'none' : undefined }}
          >
            <SystemElementsLayer
              elements={displayElements}
              selectedId={selectedElementId}
              activeNoteElementId={activeNoteElementId}
              linterHighlightIds={linterOpen ? architectureTelemetry.flaggedElementIds : undefined}
              chaosFaultIds={chaosFaultIds}
              trafficSimActive={trafficSimActive}
              onSelect={(id) => {
                if (drawing) return;
                // Chaos mode: a click takes the node down (on this screen only).
                if (
                  id !== null &&
                  chaosModeActive &&
                  sysElements.some((el) => el.id === id && el.type !== 'zone-box')
                ) {
                  setChaosFaultIds((prev) => (prev.has(id) ? prev : new Set([...prev, id])));
                  return;
                }
                setSelectedElementId(id);
                setSelectedStrokeIdx(null);
              }}
              onOpenNote={(id) => {
                setSelectedElementId(id);
                setSelectedStrokeIdx(null);
                setActiveNoteElementId((prev) => (prev === id ? null : id));
              }}
              onHoverElement={setHoveredElementId}
              onPointerDown={handleElementPointerDown}
              onResizePointerDown={handleResizePointerDown}
              onConnectPointerDown={handleConnectPointerDown}
              onDoubleClick={(_e: React.MouseEvent, elem: SystemDesignElement) => {
                if (!readOnly && !drawing) {
                  setEditingId(elem.id);
                  setEditingLabel(elem.label);
                }
              }}
              readOnly={readOnly}
              drawing={drawing}
            />
          </g>

          {/* Live Connection Arrow Preview */}
          {liveConnecting && (
            <path
              d={strokePath(buildArrowPoints(liveConnecting.from, liveConnecting.to, false))}
              fill="none"
              stroke="#2563eb"
              strokeWidth={3}
              strokeDasharray="6 4"
              strokeLinecap="round"
              strokeLinejoin="round"
              pointerEvents="none"
            />
          )}

          {/* Alignment Snap Guides */}
          {snapGuides && (
            <g className="idea-sketch__snap-guides" pointerEvents="none">
              {snapGuides.vertical.map((x, idx) => (
                <line
                  key={`v-${idx}`}
                  x1={x}
                  y1={0}
                  x2={x}
                  y2={viewHeight}
                  stroke="#3b82f6"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              ))}
              {snapGuides.horizontal.map((y, idx) => (
                <line
                  key={`h-${idx}`}
                  x1={0}
                  y1={y}
                  x2={SKETCH_WIDTH}
                  y2={y}
                  stroke="#3b82f6"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
              ))}
            </g>
          )}

          {/* Marquee Selection Box */}
          {selectBox && selectBox.width > 2 && selectBox.height > 2 && (
            <rect
              x={selectBox.x}
              y={selectBox.y}
              width={selectBox.width}
              height={selectBox.height}
              fill="rgba(59, 130, 246, 0.08)"
              stroke="#3b82f6"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          )}

          {/* Remote Collaborator Cursors Overlay */}
          {collaborators && collaborators.size > 0 && (
            <CollaboratorsOverlay collaborators={collaborators} />
          )}
        </svg>

        {/* System Architecture Studio Top Bar */}
        <SystemStudioTopBar
          elements={analysedElements}
          strokes={rawStrokes}
          activeTemplateId={activeTemplateId}
          activeTemplateVersion={activeTemplateVersion}
          savedVersions={savedVersions}
          activeSavedVersionId={activeSavedVersionId}
          deepThoughtsOpen={deepThoughtsOpen}
          linterOpen={linterOpen}
          trafficSimActive={trafficSimActive}
          chaosModeActive={chaosModeActive}
          gridMode={gridMode}
          readOnly={readOnly}
          onSelectTemplateVersion={
            activeTemplateId ? (verId) => handleApplyTemplate(activeTemplateId, verId) : undefined
          }
          onSaveVersionSnapshot={handleSaveVersionSnapshot}
          onRestoreVersionSnapshot={handleRestoreVersionSnapshot}
          onToggleDeepThoughts={() => {
            setDeepThoughtsOpen((prev) => !prev);
            setLinterOpen(false);
          }}
          onToggleLinter={() => {
            setLinterOpen((prev) => !prev);
            setDeepThoughtsOpen(false);
          }}
          onToggleTrafficSim={() => setTrafficSimActive((prev) => !prev)}
          onToggleChaosMode={() => {
            // Leaving chaos mode brings every simulated outage back up.
            if (chaosModeActive) setChaosFaultIds(new Set());
            setChaosModeActive(!chaosModeActive);
          }}
          onAutoLayout={handleAutoLayout}
          onOpenQuickInsert={() => setQuickInsertOpen((prev) => !prev)}
          onCycleGridMode={handleCycleGridMode}
        />

        {/* Selection Action HUD */}
        {!readOnly && !drawing && (selectedElementId !== null || selectedStrokeIdx !== null) && (
          <NativeSelectionHud
            selectedElement={
              selectedElementId !== null
                ? displayElements.find((e) => e.id === selectedElementId)
                : undefined
            }
            activeNoteElementId={activeNoteElementId}
            onToggleNote={() =>
              selectedElementId !== null &&
              setActiveNoteElementId((prev) =>
                prev === selectedElementId ? null : selectedElementId,
              )
            }
            onStepReplicas={handleStepSelectedReplicas}
            onToggleLock={handleToggleSelectedLock}
            onDuplicate={handleDuplicateSelection}
            onDelete={handleDeleteSelection}
          />
        )}

        {deepThoughtsOpen && (
          <SystemDeepThoughtsDrawer
            elements={displayElements}
            strokes={rawStrokes}
            activeTemplateId={activeTemplateId}
            activeTemplateVersion={activeTemplateVersion}
            savedVersions={savedVersions}
            readOnly={readOnly}
            onSelectTemplateVersion={
              activeTemplateId ? (verId) => handleApplyTemplate(activeTemplateId, verId) : undefined
            }
            onInjectFault={handleInjectFault}
            onPinCapacityCard={handlePinCapacityCard}
            onClose={() => setDeepThoughtsOpen(false)}
          />
        )}

        {linterOpen && (
          <SystemArchitectureLinterPopover
            elements={displayElements}
            readOnly={readOnly}
            onApplyFix={handleApplyLintFix}
            onApplyAllFixes={handleApplyAllLintFixes}
            onSelectElement={(id) => {
              setSelectedElementId(id);
              setSelectedStrokeIdx(null);
            }}
            onClose={() => setLinterOpen(false)}
          />
        )}

        {quickInsertOpen && (
          <SystemQuickInsertPalette
            onAddPrimitive={handleAddPrimitive}
            onApplyTemplate={handleApplyTemplate}
            onClose={() => setQuickInsertOpen(false)}
          />
        )}

        <NativeAnnotationPopovers
          displayElements={displayElements}
          activeNoteElementId={activeNoteElementId}
          hoveredElementId={hoveredElementId}
          notesOverviewOpen={notesOverviewOpen}
          canvasDimensions={canvasDimensions}
          viewHeight={viewHeight}
          currentUserName={currentUserName}
          readOnly={readOnly}
          onUpdateNote={handleUpdateElementNote}
          onCloseNote={() => setActiveNoteElementId(null)}
          onSelectOverviewElement={(id) => {
            setSelectedElementId(id);
            setSelectedStrokeIdx(null);
            setActiveNoteElementId(id);
          }}
          onCloseOverview={() => setNotesOverviewOpen(false)}
        />

        {/* Inline Label Editing Input Modal / Overlay */}
        {editingId && (
          <NativeInlineLabelEditor
            element={displayElements.find((el) => el.id === editingId)}
            editingLabel={editingLabel}
            canvasWidth={canvasDimensions.width}
            viewHeight={viewHeight}
            onChangeLabel={setEditingLabel}
            onCommit={handleLabelCommit}
            onCancel={handleLabelCancel}
          />
        )}

        {/* Floating Top/Bottom Pen Bar */}
        {!readOnly && (
          <NativePenToolbar
            prefs={prefs}
            inkMode={inkMode}
            palette={palette}
            activeColor={activeColor}
            selectedStrokeIdx={selectedStrokeIdx}
            compactBar={compactBar}
            notesOverviewOpen={notesOverviewOpen}
            annotatedCount={displayElements.filter(hasSystemNodeAnnotations).length}
            canUndo={undoStack.length > 0}
            confirmingClear={confirmingClear}
            strokeCount={rawStrokes.length}
            elementCount={sysElements.length}
            onSelectTool={(tool) => setPrefsState((p) => ({ ...p, tool }))}
            onSelectColor={(color) => {
              if (selectedStrokeIdx !== null && !inkMode) {
                const target = strokes[selectedStrokeIdx];
                if (target) {
                  const encoded = encodeStroke({ ...target, color });
                  if (encoded) {
                    const next = rawStrokes.map((raw, idx) =>
                      idx === selectedStrokeIdx ? encoded : raw,
                    );
                    setRawStrokes(next);
                    emitChange(next, sysElements);
                  }
                }
              }
              setPrefsState((p) =>
                inkMode === 'highlight' ? { ...p, highlight: color } : { ...p, pen: color },
              );
            }}
            onSelectSize={(size) => setPrefsState((p) => ({ ...p, size }))}
            onToggleNotesOverview={() => setNotesOverviewOpen((prev) => !prev)}
            onUndo={handleUndo}
            onClear={handleClear}
            onToggleCompact={() => setCompactBar((prev) => !prev)}
          />
        )}
      </div>
    </div>
  );
}
