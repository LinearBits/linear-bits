import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import {
  decodeStrokesReusing,
  singleStrokeBounds,
  sketchViewHeight,
  migrateLegacyWhiteboardPayload,
  type SketchMode,
  type SketchStroke,
} from './ideaSketchStrokes';
import {
  SystemPanel,
  MAX_LABEL_LENGTH,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
} from './ideaSystemPrimitives';
import type { SystemDesignTemplateVersionId } from './ideaSystemTemplates';
import {
  SystemStudioTopBar,
  analyzeSystemArchitecture,
  type SketchGridMode,
} from './SystemDesignStudioTools';
import { EMPTY_SET } from './whiteboard/WhiteboardChrome';
import {
  DEFAULT_PREFS,
  SKETCH_HIGHLIGHT_COLORS,
  SKETCH_PEN_COLORS,
  type PenPrefs,
} from './whiteboard/whiteboardPrefs';
import { applyLiveElementTransform } from './whiteboard/whiteboardSystemActions';
import type {
  CollaboratorPointer,
  WhiteboardLists,
  WhiteboardUndoStep,
} from './whiteboard/nativeWhiteboardModel';
import { NativeWhiteboardCanvas } from './whiteboard/NativeWhiteboardCanvas';
import { NativeWhiteboardStudioChrome } from './whiteboard/NativeWhiteboardStudioChrome';
import { useNativeWhiteboardSync } from './whiteboard/useNativeWhiteboardSync';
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

  const { emitChange } = useNativeWhiteboardSync({
    initial,
    initialData,
    remoteRev,
    boardRef,
    onChange,
    flushOnUnmount,
    setRawStrokes,
    setSysElements,
    setSelectedStrokeIdx,
    setUndoStack,
  });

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
      data-grid={gridMode !== 'plain' || undefined}
      data-grid-mode={gridMode}
    >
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

      <div className="idea-sketch__main">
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
            if (chaosModeActive) setChaosFaultIds(new Set());
            setChaosModeActive(!chaosModeActive);
          }}
          onAutoLayout={handleAutoLayout}
          onOpenQuickInsert={() => setQuickInsertOpen((prev) => !prev)}
          onCycleGridMode={handleCycleGridMode}
        />

        <div
          ref={canvasWrapRef}
          className="idea-sketch__canvas-wrap relative flex min-h-0 flex-1 flex-col overflow-hidden"
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onPointerMove={handleCanvasWrapPointerMove}
          onPointerUp={handleCanvasWrapPointerUp}
          onPointerCancel={handleCanvasWrapPointerCancel}
        >
          <NativeWhiteboardCanvas
            viewHeight={viewHeight}
            displayStrokes={displayStrokes}
            erasing={erasing}
            selectedStrokeIndices={selectedStrokeIndices}
            selectedStrokeBounds={selectedStrokeBounds}
            live={live}
            drawing={drawing}
            readOnly={readOnly}
            displayElements={displayElements}
            sysElements={sysElements}
            selectedElementId={selectedElementId}
            activeNoteElementId={activeNoteElementId}
            linterOpen={linterOpen}
            flaggedElementIds={architectureTelemetry.flaggedElementIds}
            chaosModeActive={chaosModeActive}
            chaosFaultIds={chaosFaultIds}
            trafficSimActive={trafficSimActive}
            liveConnecting={liveConnecting}
            snapGuides={snapGuides}
            selectBox={selectBox}
            collaborators={collaborators}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onStrokeResizePointerDown={handleStrokeResizePointerDown}
            onElementPointerDown={handleElementPointerDown}
            onResizePointerDown={handleResizePointerDown}
            onConnectPointerDown={handleConnectPointerDown}
            setChaosFaultIds={setChaosFaultIds}
            setSelectedElementId={setSelectedElementId}
            setSelectedStrokeIdx={setSelectedStrokeIdx}
            setActiveNoteElementId={setActiveNoteElementId}
            setHoveredElementId={setHoveredElementId}
            setEditingId={setEditingId}
            setEditingLabel={setEditingLabel}
          />

          <NativeWhiteboardStudioChrome
            hideTopBar
            readOnly={readOnly}
            drawing={drawing}
            analysedElements={analysedElements}
            displayElements={displayElements}
            sysElements={sysElements}
            rawStrokes={rawStrokes}
            strokes={strokes}
            activeTemplateId={activeTemplateId}
            activeTemplateVersion={activeTemplateVersion}
            savedVersions={savedVersions}
            activeSavedVersionId={activeSavedVersionId}
            deepThoughtsOpen={deepThoughtsOpen}
            linterOpen={linterOpen}
            trafficSimActive={trafficSimActive}
            chaosModeActive={chaosModeActive}
            quickInsertOpen={quickInsertOpen}
            gridMode={gridMode}
            selectedElementId={selectedElementId}
            selectedStrokeIdx={selectedStrokeIdx}
            activeNoteElementId={activeNoteElementId}
            hoveredElementId={hoveredElementId}
            notesOverviewOpen={notesOverviewOpen}
            compactBar={compactBar}
            canvasDimensions={canvasDimensions}
            viewHeight={viewHeight}
            currentUserName={currentUserName}
            editingId={editingId}
            editingLabel={editingLabel}
            prefs={prefs}
            inkMode={inkMode}
            palette={palette}
            activeColor={activeColor}
            canUndo={undoStack.length > 0}
            confirmingClear={confirmingClear}
            onApplyTemplate={handleApplyTemplate}
            onSaveVersionSnapshot={handleSaveVersionSnapshot}
            onRestoreVersionSnapshot={handleRestoreVersionSnapshot}
            setDeepThoughtsOpen={setDeepThoughtsOpen}
            setLinterOpen={setLinterOpen}
            setTrafficSimActive={setTrafficSimActive}
            onToggleChaosMode={() => {
              // Leaving chaos mode brings every simulated outage back up.
              if (chaosModeActive) setChaosFaultIds(new Set());
              setChaosModeActive(!chaosModeActive);
            }}
            onAutoLayout={handleAutoLayout}
            setQuickInsertOpen={setQuickInsertOpen}
            onCycleGridMode={handleCycleGridMode}
            setActiveNoteElementId={setActiveNoteElementId}
            setSelectedElementId={setSelectedElementId}
            setSelectedStrokeIdx={setSelectedStrokeIdx}
            setNotesOverviewOpen={setNotesOverviewOpen}
            setCompactBar={setCompactBar}
            setPrefsState={setPrefsState}
            setRawStrokes={setRawStrokes}
            emitChange={emitChange}
            onStepSelectedReplicas={handleStepSelectedReplicas}
            onToggleSelectedLock={handleToggleSelectedLock}
            onDuplicateSelection={handleDuplicateSelection}
            onDeleteSelection={handleDeleteSelection}
            onInjectFault={handleInjectFault}
            onPinCapacityCard={handlePinCapacityCard}
            onApplyLintFix={handleApplyLintFix}
            onApplyAllLintFixes={handleApplyAllLintFixes}
            onAddPrimitive={handleAddPrimitive}
            onUpdateElementNote={handleUpdateElementNote}
            setEditingLabel={setEditingLabel}
            onLabelCommit={handleLabelCommit}
            onLabelCancel={handleLabelCancel}
            onUndo={handleUndo}
            onClear={handleClear}
          />
        </div>
      </div>
    </div>
  );
}
