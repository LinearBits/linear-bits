/**
 * Sketch node kind (`whiteboard`). Strokes live in `note.strokes` (encoded by
 * ideaSketchStrokes.ts, in a 1000-unit-wide virtual canvas so the drawing
 * scales with its card). Outside draw mode the drawing is a static picture and
 * pressing it moves the card; draw mode — double-click, Enter or "Draw" —
 * shows the pen bar, and only then does the canvas capture the pointer.
 * The pen is personal (remembered per browser); a card can set a default pen
 * colour / size in `meta.penColor` / `meta.penSize` that seeds the pen each
 * time someone starts drawing on it. `meta.grid` false hides the dot grid.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { PenToolIcon } from 'lucide-react';
import { focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SKETCH_WIDTH, sketchViewHeight } from './ideaSketchStrokes';
import {
  SystemPanel,
  SYSTEM_TEXT_NOTE_ID_PREFIX,
  MAX_LABEL_LENGTH,
  decodeSystemElements,
  type SystemDesignElement,
} from './ideaSystemPrimitives';
import type { SystemDesignTemplateVersionId } from './ideaSystemTemplates';
import { analyzeSystemArchitecture, type SketchGridMode } from './SystemDesignStudioTools';
import './idea-node-sketch.css';
import {
  CLEAR_CONFIRM_MS,
  SKETCH_SIZE,
  cardPenColor,
  cardPenSize,
  myLastStrokeIndex,
  readPrefs,
  requestClear,
  savePrefs,
  seededPenPrefs,
  undoMyStroke,
  useCanvasSize,
  type PenPrefs,
} from './whiteboard/whiteboardPrefs';
import { cardViewHeight, underlayOf, type Underlay } from './whiteboard/whiteboardExport';
import {
  EMPTY_SET,
  SketchBadge,
  SketchSettings,
  sketchActions,
} from './whiteboard/WhiteboardChrome';
import { applyLiveElementTransform } from './whiteboard/whiteboardSystemActions';
import { IdeaWhiteboardCardViewport } from './whiteboard/IdeaWhiteboardCardViewport';
import { useIdeaWhiteboardStudioActions } from './whiteboard/useIdeaWhiteboardStudioActions';
import { useIdeaWhiteboardElementPointer } from './whiteboard/useIdeaWhiteboardElementPointer';
import { useIdeaWhiteboardDrawing } from './whiteboard/useIdeaWhiteboardDrawing';
import { useIdeaWhiteboardOptimistic } from './whiteboard/useIdeaWhiteboardOptimistic';
import { useIdeaWhiteboardShortcuts } from './whiteboard/useIdeaWhiteboardShortcuts';

export { type PenPrefs };

export function IdeaWhiteboardCardBody({
  note,
  board,
  env,
  editing,
  setEditing,
  selected,
}: IdeaNodeBodyProps) {
  const drawing = editing && board.canEdit;
  const [prefs, setPrefsState] = useState<PenPrefs>(readPrefs);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  const size = useCanvasSize(canvasWrapRef);
  const viewHeight = size ? sketchViewHeight(size.width, size.height) : cardViewHeight(note);

  const {
    sysElements,
    commitSysElements,
    activeStrokeStrings,
    setOptimisticStrokes,
    commitNextStrokes,
    savedVersions,
    setOptimisticSysVersionsRaw,
    strokes,
  } = useIdeaWhiteboardOptimistic({
    note,
    board,
    notify: env.notify,
    viewHeight,
  });

  const runtime = useAppRuntime();
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedElementIds, setSelectedElementIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [selectedStrokeIndices, setSelectedStrokeIndices] =
    useState<ReadonlySet<number>>(EMPTY_SET);
  const [editingElement, setEditingElement] = useState<{ id: string; label: string } | null>(null);
  const [pendingTextTool, setPendingTextTool] = useState<{
    x: number;
    y: number;
    value: string;
  } | null>(null);
  const [activeNoteElementId, setActiveNoteElementId] = useState<string | null>(null);
  const [hoveredElementId, setHoveredElementId] = useState<string | null>(null);
  const [notesOverviewOpen, setNotesOverviewOpen] = useState(false);
  const [compactBar, setCompactBar] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [activeTemplateVersion, setActiveTemplateVersion] =
    useState<SystemDesignTemplateVersionId>('v3');
  const [activeSavedVersionId, setActiveSavedVersionId] = useState<string | null>(null);
  const [deepThoughtsOpen, setDeepThoughtsOpen] = useState(false);
  const [linterOpen, setLinterOpen] = useState(false);
  const [trafficSimActive, setTrafficSimActive] = useState(false);
  const [chaosModeActive, setChaosModeActive] = useState(false);
  const [chaosFaultIds, setChaosFaultIds] = useState<ReadonlySet<string>>(() => new Set());
  const [quickInsertOpen, setQuickInsertOpen] = useState(false);
  const [gridMode, setGridMode] = useState<SketchGridMode>(() =>
    note.meta.grid === false ? 'plain' : 'dots',
  );

  const {
    live,
    setLive,
    erasing,
    marqueeBox,
    displayedStrokes,
    strokeSelectionBounds,
    resetTransient,
    handleColorPick,
    handleSizePick,
    handleDeleteSelection,
    handleDuplicateSelection,
    handleNudgeSelection,
    handleStrokeResizePointerDown,
    onPointerDown,
    onPointerMove,
    finish,
  } = useIdeaWhiteboardDrawing({
    noteId: note.id,
    board,
    env,
    viewHeight,
    canvasWrapRef,
    prefs,
    strokes,
    activeStrokeStrings,
    sysElements,
    selectedElementId,
    selectedElementIds,
    selectedStrokeIndices,
    commitSysElements,
    commitNextStrokes,
    setSelectedElementId,
    setSelectedElementIds,
    setSelectedStrokeIndices,
    setPendingTextTool,
  });

  // Whether system elements can be interacted with right now:
  // Either outside draw mode OR inside draw mode when the `Select (V)` tool is active!
  const elementsInteractive = board.canEdit && (!drawing || prefs.tool === 'select');

  const {
    liveMoving,
    liveResizing,
    snapGuides,
    handleElementPointerDown,
    handleResizePointerDown,
    handleConnectPointerDown,
    handleCanvasWrapPointerMove,
    handleCanvasWrapPointerUp,
  } = useIdeaWhiteboardElementPointer({
    noteId: note.id,
    board,
    viewHeight,
    canvasWrapRef,
    sysElements,
    elementsInteractive,
    chaosModeActive,
    selectedElementId,
    prefs,
    commitSysElements,
    setLive,
    setChaosFaultIds,
    setSelectedElementIds,
    setSelectedStrokeIndices,
  });

  const {
    handleUpdateElementNote,
    handleSaveVersionSnapshot,
    handleRestoreVersionSnapshot,
    handleApplyLintFix,
    handleApplyAllLintFixes,
    handleAutoLayout,
    handleAlignSelected,
    handleInjectFault,
    handleStepSelectedReplicas,
    handleToggleSelectedLock,
    handleCycleGridMode,
    handleAddPrimitive,
    handlePinCapacityCard,
    handleApplyTemplate,
    handleDragOver,
    handleDrop,
  } = useIdeaWhiteboardStudioActions({
    noteId: note.id,
    board,
    env,
    viewHeight,
    canvasWrapRef,
    sysElements,
    activeStrokeStrings,
    savedVersions,
    selectedElementId,
    selectedElementIds,
    commitSysElements,
    commitNextStrokes,
    setOptimisticSysVersionsRaw,
    setActiveSavedVersionId,
    setActiveTemplateId,
    setActiveTemplateVersion,
    setChaosFaultIds,
    setLinterOpen,
    setGridMode,
    setSelectedElementId,
    setSelectedElementIds,
    setSelectedStrokeIndices,
  });

  const transformedElements = useMemo(
    () => applyLiveElementTransform(sysElements, liveMoving, liveResizing),
    [sysElements, liveMoving, liveResizing],
  );

  // A simulated fault is shown (and linted) as a down node on this screen
  // only; it is never written to the shared diagram.
  const displayElements = useMemo(
    () =>
      chaosFaultIds.size === 0
        ? transformedElements
        : transformedElements.map((el) =>
            chaosFaultIds.has(el.id) ? { ...el, status: 'down' as const } : el,
          ),
    [transformedElements, chaosFaultIds],
  );

  const architectureTelemetry = useMemo(
    () => analyzeSystemArchitecture(displayElements),
    [displayElements],
  );

  const handleElementDoubleClick = useCallback(
    (_e: React.MouseEvent, element: SystemDesignElement) => {
      if (!elementsInteractive) return;
      setEditingElement({ id: element.id, label: element.label });
    },
    [elementsInteractive],
  );

  const handleRenameCommit = useCallback(
    (newLabel: string) => {
      if (!editingElement) return;
      const trimmed = newLabel.trim();
      if (trimmed) {
        const next = sysElements.map((el) =>
          el.id === editingElement.id ? { ...el, label: trimmed.slice(0, MAX_LABEL_LENGTH) } : el,
        );
        commitSysElements(next);
      }
      setEditingElement(null);
    },
    [commitSysElements, editingElement, sysElements],
  );

  const handlePendingTextCommit = useCallback(
    (value: string) => {
      if (!pendingTextTool) return;
      const trimmed = value.trim();
      if (trimmed && board.canEdit) {
        const w = Math.max(80, Math.min(280, trimmed.length * 8 + 28));
        const h = 42;
        const newElem: SystemDesignElement = {
          id: `${SYSTEM_TEXT_NOTE_ID_PREFIX}${Math.random().toString(36).slice(2, 9)}`,
          type: 'client',
          x: Math.max(0, Math.min(SKETCH_WIDTH - w, pendingTextTool.x)),
          y: Math.max(0, Math.min(viewHeight - h, pendingTextTool.y)),
          width: w,
          height: h,
          label: trimmed.slice(0, MAX_LABEL_LENGTH),
        };
        const next = [...sysElements, newElem];
        commitSysElements(next);
        setSelectedElementId(newElem.id);
      }
      setPendingTextTool(null);
    },
    [board.canEdit, commitSysElements, pendingTextTool, sysElements, viewHeight],
  );

  useEffect(() => {
    if (!selected) {
      setSelectedElementId(null);
      setSelectedElementIds(new Set());
      setSelectedStrokeIndices(EMPTY_SET);
    }
  }, [selected]);

  const underId = note.meta.under;
  const underAspect = note.meta.underAspect;
  const underImage = underlayOf(underId, underAspect, board.notes);
  const underHref = underImage?.href ?? '';
  const underHeight = underImage?.height ?? null;
  const under = useMemo(
    (): Underlay | null =>
      typeof underId === 'string' && underHref
        ? { id: underId, href: underHref, height: underHeight }
        : null,
    [underId, underHref, underHeight],
  );
  const grid = note.meta.grid !== false;
  const [confirmingClear, setConfirmingClear] = useState(false);
  const canUndo = myLastStrokeIndex(note.id, activeStrokeStrings, runtime) >= 0;

  // Starting to draw picks up the card's default pen (not saved as personal prefs).
  const penSeed = `${cardPenColor(note) ?? ''}|${cardPenSize(note) ?? ''}`;
  useEffect(() => {
    if (!drawing) return;
    setPrefsState((current) => seededPenPrefs(current, note));
    // Seed on entering draw mode (or when the card's default changes), not on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing, penSeed]);

  const setPrefs = (patch: Partial<PenPrefs>) =>
    setPrefsState((current) => {
      const next = { ...current, ...patch };
      savePrefs(next);
      return next;
    });

  const exitDrawing = () => {
    resetTransient();
    setEditing(false);
    focusCard(wrapRef.current);
  };

  useEffect(() => {
    if (editing && (!selected || !board.canEdit)) setEditing(false);
  }, [editing, selected, board.canEdit, setEditing]);

  useEffect(() => {
    if (drawing) return;
    resetTransient();
  }, [drawing, resetTransient]);

  useEffect(() => {
    if (!confirmingClear) return;
    const timer = window.setTimeout(() => setConfirmingClear(false), CLEAR_CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [confirmingClear]);

  const undo = () => {
    if (!undoMyStroke(note, board, runtime)) env.notify('No strokes of yours left to undo');
  };

  const clear = () => {
    const result = requestClear(note, board, runtime);
    if (result === 'cleared') {
      setOptimisticStrokes(null);
      setSelectedStrokeIndices(EMPTY_SET);
    }
    setConfirmingClear(result === 'armed');
  };

  useIdeaWhiteboardShortcuts({
    selected,
    selectedElementId,
    canEdit: board.canEdit,
    drawing,
    setPrefs,
    setActiveNoteElementId,
    setSelectedElementId,
    handleDeleteSelection,
    handleDuplicateSelection,
    handleNudgeSelection,
    undo,
    exitDrawing,
  });

  const strokeCount = activeStrokeStrings.length;
  const hasSelection =
    selectedStrokeIndices.size > 0 || selectedElementId !== null || selectedElementIds.size > 0;
  const hint = drawing
    ? prefs.tool === 'select'
      ? 'Click or box-select any shape or component to move & resize'
      : 'Draw here · Shift for perfect squares, circles & straight lines'
    : board.canEdit
      ? 'Double-click or press Enter to sketch'
      : 'No strokes yet.';

  return (
    <div
      ref={wrapRef}
      className="idea-sketch"
      data-grid={(grid && gridMode !== 'plain') || undefined}
      data-grid-mode={gridMode}
      data-drawing={drawing || undefined}
      data-tool={drawing ? prefs.tool : undefined}
    >
      <SystemPanel
        onAddPrimitive={handleAddPrimitive}
        onApplyTemplate={handleApplyTemplate}
        activeTemplateId={activeTemplateId}
        activeTemplateVersion={activeTemplateVersion}
        readOnly={!board.canEdit}
      />
      <IdeaWhiteboardCardViewport
        canvasWrapRef={canvasWrapRef}
        canEdit={board.canEdit}
        drawing={drawing}
        prefs={prefs}
        setPrefs={setPrefs}
        size={size}
        viewHeight={viewHeight}
        under={under}
        strokeCount={strokeCount}
        hint={hint}
        hasSelection={hasSelection}
        displayElements={displayElements}
        elementsInteractive={elementsInteractive}
        selectedElementId={selectedElementId}
        selectedElementIds={selectedElementIds}
        activeNoteElementId={activeNoteElementId}
        hoveredElementId={hoveredElementId}
        notesOverviewOpen={notesOverviewOpen}
        compactBar={compactBar}
        architectureTelemetry={architectureTelemetry}
        linterOpen={linterOpen}
        deepThoughtsOpen={deepThoughtsOpen}
        quickInsertOpen={quickInsertOpen}
        trafficSimActive={trafficSimActive}
        chaosModeActive={chaosModeActive}
        chaosFaultIds={chaosFaultIds}
        gridMode={gridMode}
        roughShapes={note.meta.roughShapes === true}
        activeTemplateId={activeTemplateId}
        activeTemplateVersion={activeTemplateVersion}
        savedVersions={savedVersions}
        activeSavedVersionId={activeSavedVersionId}
        activeStrokeStrings={activeStrokeStrings}
        displayedStrokes={displayedStrokes}
        selectedStrokeIndices={selectedStrokeIndices}
        erasing={erasing}
        live={live}
        snapGuides={snapGuides}
        strokeSelectionBounds={strokeSelectionBounds}
        marqueeBox={marqueeBox}
        canUndo={canUndo}
        confirmingClear={confirmingClear}
        pendingTextTool={pendingTextTool}
        editingElement={editingElement}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onCanvasWrapPointerMove={handleCanvasWrapPointerMove}
        onCanvasWrapPointerUp={handleCanvasWrapPointerUp}
        onSvgPointerDown={onPointerDown}
        onSvgPointerMove={onPointerMove}
        onSvgPointerUp={(event) => finish(event, false)}
        onSvgPointerCancel={(event) => finish(event, true)}
        setSelectedElementId={setSelectedElementId}
        setSelectedElementIds={setSelectedElementIds}
        setSelectedStrokeIndices={setSelectedStrokeIndices}
        setActiveNoteElementId={setActiveNoteElementId}
        setHoveredElementId={setHoveredElementId}
        setNotesOverviewOpen={setNotesOverviewOpen}
        setCompactBar={setCompactBar}
        setDeepThoughtsOpen={setDeepThoughtsOpen}
        setLinterOpen={setLinterOpen}
        setTrafficSimActive={setTrafficSimActive}
        setChaosModeActive={setChaosModeActive}
        setQuickInsertOpen={setQuickInsertOpen}
        setPendingTextTool={setPendingTextTool}
        setEditingElement={setEditingElement}
        onElementPointerDown={handleElementPointerDown}
        onElementDoubleClick={handleElementDoubleClick}
        onResizePointerDown={handleResizePointerDown}
        onConnectPointerDown={handleConnectPointerDown}
        onStrokeResizePointerDown={handleStrokeResizePointerDown}
        onColorPick={handleColorPick}
        onSizePick={handleSizePick}
        onUndo={undo}
        onClear={clear}
        onDone={exitDrawing}
        onApplyTemplate={handleApplyTemplate}
        onSaveVersionSnapshot={handleSaveVersionSnapshot}
        onRestoreVersionSnapshot={handleRestoreVersionSnapshot}
        onAutoLayout={handleAutoLayout}
        onCycleGridMode={handleCycleGridMode}
        onCopySpec={(kind) =>
          env.notify(
            kind === 'mermaid'
              ? 'Copied Mermaid architecture flowchart to clipboard'
              : 'Copied Staff+ Architecture RFC Markdown to clipboard',
          )
        }
        onStepSelectedReplicas={handleStepSelectedReplicas}
        onToggleSelectedLock={handleToggleSelectedLock}
        onAlignSelected={handleAlignSelected}
        onDuplicateSelection={handleDuplicateSelection}
        onDeleteSelection={handleDeleteSelection}
        onInjectFault={handleInjectFault}
        onPinCapacityCard={handlePinCapacityCard}
        onApplyLintFix={handleApplyLintFix}
        onApplyAllLintFixes={handleApplyAllLintFixes}
        onAddPrimitive={handleAddPrimitive}
        onUpdateElementNote={handleUpdateElementNote}
        onCommitPendingText={handlePendingTextCommit}
        onCommitRename={handleRenameCommit}
      />
    </div>
  );
}

export const SKETCH_NODE: IdeaNodeKindModule = {
  kind: 'whiteboard',
  label: 'Sketch',
  icon: PenToolIcon,
  size: SKETCH_SIZE,
  minSize: { width: 440, height: 320 },
  Body: IdeaWhiteboardCardBody,
  Badge: SketchBadge,
  Settings: SketchSettings,
  actions: sketchActions,
  edit: 'inline',
  summary: (note) => {
    const count = note.strokes.length;
    const nodes =
      typeof note.meta.sysElements === 'string' && note.meta.sysElements
        ? decodeSystemElements(note.meta.sysElements).length
        : 0;
    const parts: string[] = [];
    if (nodes) parts.push(`${nodes} ${nodes === 1 ? 'architecture node' : 'architecture nodes'}`);
    if (count) parts.push(`${count} ${count === 1 ? 'stroke' : 'strokes'}`);
    const base = parts.length ? `Sketch with ${parts.join(' and ')}` : 'Empty sketch';
    return typeof note.meta.under === 'string' ? `${base}, drawn over an image` : base;
  },
};
