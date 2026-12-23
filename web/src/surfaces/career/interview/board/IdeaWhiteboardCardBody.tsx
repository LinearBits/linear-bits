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
import { PenToolIcon } from 'lucide-react';
import { focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import {
  SKETCH_WIDTH,
  decodeStrokesReusing,
  sameStrokeList,
  sketchViewHeight,
  type SketchStroke,
} from './ideaSketchStrokes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  decodeSystemElements,
  decodeSystemVersions,
  encodeSystemElements,
  hasSystemNodeAnnotations,
  SystemElementsLayer,
  SystemPanel,
  SYSTEM_TEXT_NOTE_ID_PREFIX,
  MAX_LABEL_LENGTH,
  type SystemDesignElement,
} from './ideaSystemPrimitives';
import type { SystemDesignTemplateVersionId } from './ideaSystemTemplates';
import {
  analyzeSystemArchitecture,
  SystemStudioTopBar,
  type SketchGridMode,
} from './SystemDesignStudioTools';
import './idea-node-sketch.css';
import {
  CLEAR_CONFIRM_MS,
  SKETCH_FULL_NOTICE,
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
  type SizeIndex,
} from './whiteboard/whiteboardPrefs';
import { cardViewHeight, underlayOf, type Underlay } from './whiteboard/whiteboardExport';
import {
  EMPTY_SET,
  PenBar,
  SketchBadge,
  SketchSettings,
  StrokeLayer,
  StrokeShape,
  sketchActions,
} from './whiteboard/WhiteboardChrome';
import {
  TOOL_KEY_SHORTCUTS,
  applyLiveElementTransform,
} from './whiteboard/whiteboardSystemActions';
import {
  IdeaCardInlineInputs,
  IdeaCardSelectionHud,
  IdeaCardStudioPopovers,
  IdeaSnapGuides,
  IdeaStrokeSelectionBox,
} from './whiteboard/IdeaWhiteboardOverlays';
import { useIdeaWhiteboardStudioActions } from './whiteboard/useIdeaWhiteboardStudioActions';
import { useIdeaWhiteboardElementPointer } from './whiteboard/useIdeaWhiteboardElementPointer';
import { useIdeaWhiteboardDrawing } from './whiteboard/useIdeaWhiteboardDrawing';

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

  // Optimistic local overrides so interactive moves/templates immediately render even on mock boards
  const [optimisticSysRaw, setOptimisticSysRaw] = useState<string | null | undefined>(undefined);
  const lastPropSysRawRef = useRef(note.meta.sysElements);
  if (lastPropSysRawRef.current !== note.meta.sysElements) {
    lastPropSysRawRef.current = note.meta.sysElements;
    if (optimisticSysRaw !== undefined) setOptimisticSysRaw(undefined);
  }
  const effectiveSysRaw = optimisticSysRaw !== undefined ? optimisticSysRaw : note.meta.sysElements;

  const sysElements = useMemo(
    () => decodeSystemElements(effectiveSysRaw, viewHeight),
    [effectiveSysRaw, viewHeight],
  );

  const commitSysElements = useCallback(
    (next: readonly SystemDesignElement[]) => {
      const encoded = encodeSystemElements(next, viewHeight);
      // Over the card's meta cap the encode is null: writing it would wipe the diagram.
      if (encoded === null && next.length > 0) {
        env.notify(SKETCH_FULL_NOTICE);
        return;
      }
      setOptimisticSysRaw(encoded);
      board.setNoteMeta(note.id, { sysElements: encoded });
      board.checkpoint();
    },
    [board, env, note.id, viewHeight],
  );

  const [optimisticStrokes, setOptimisticStrokes] = useState<readonly string[] | null>(null);
  const lastPropStrokesRef = useRef(note.strokes);
  if (!sameStrokeList(lastPropStrokesRef.current, note.strokes)) {
    lastPropStrokesRef.current = note.strokes;
    if (optimisticStrokes !== null) setOptimisticStrokes(null);
  }
  const activeStrokeStrings = optimisticStrokes ?? note.strokes;

  const commitNextStrokes = useCallback(
    (nextEncoded: string[]) => {
      setOptimisticStrokes(nextEncoded);
      board.checkpoint();
      const boardWithReplace = board as IdeaBoardApi & {
        replaceStrokes?: (id: string, next: readonly string[]) => boolean;
      };
      if (typeof boardWithReplace.replaceStrokes === 'function') {
        boardWithReplace.replaceStrokes(note.id, nextEncoded);
      } else {
        board.clearStrokes(note.id);
        for (const s of nextEncoded) {
          board.addStroke(note.id, s);
        }
      }
    },
    [board, note.id],
  );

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
  const [optimisticSysVersionsRaw, setOptimisticSysVersionsRaw] = useState<
    string | null | undefined
  >(undefined);
  const lastPropVersionsRawRef = useRef(note.meta.sysVersions);
  if (lastPropVersionsRawRef.current !== note.meta.sysVersions) {
    lastPropVersionsRawRef.current = note.meta.sysVersions;
    if (optimisticSysVersionsRaw !== undefined) setOptimisticSysVersionsRaw(undefined);
  }
  const effectiveSysVersionsRaw =
    optimisticSysVersionsRaw !== undefined ? optimisticSysVersionsRaw : note.meta.sysVersions;
  const savedVersions = useMemo(
    () => decodeSystemVersions(effectiveSysVersionsRaw, viewHeight),
    [effectiveSysVersionsRaw, viewHeight],
  );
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

  // The board hands every card a fresh strokes array on any change; decode only
  // when this sketch's own strokes changed.
  const strokeList = useRef(activeStrokeStrings);
  if (!sameStrokeList(strokeList.current, activeStrokeStrings))
    strokeList.current = activeStrokeStrings;
  const stableStrokes = strokeList.current;
  const decoded = useRef<ReadonlyMap<string, SketchStroke | null>>(new Map());
  const strokes = useMemo(() => {
    const next = decodeStrokesReusing(stableStrokes, decoded.current);
    decoded.current = next.byValue;
    return next.strokes;
  }, [stableStrokes]);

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

  // Outside draw mode: delete or nudge selected system element. Captured, as
  // the draw-mode keys are: the board's own window listener runs first in the
  // bubble phase, and its Delete removed the whole card (N added a new one).
  useEffect(() => {
    if (!selected || !selectedElementId || !board.canEdit || drawing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as Element | null;
      // Fields, menus and dialogs over the board keep their own keys.
      if (
        target?.closest?.(
          'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [aria-modal="true"]',
        )
      ) {
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        e.stopPropagation();
        setActiveNoteElementId((prev) => (prev === selectedElementId ? null : selectedElementId));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteSelection();
      } else if (e.key === 'Escape') {
        setActiveNoteElementId(null);
        setSelectedElementId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [selected, selectedElementId, board.canEdit, drawing, handleDeleteSelection]);

  // Sketches re-render on every board edit (an underlay can change anywhere):
  // keep the underlay the same object until its own picture or aspect changes.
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
  const canUndo = myLastStrokeIndex(note.id, activeStrokeStrings) >= 0;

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

  // Leave draw mode when the card loses selection or the board turns read-only.
  useEffect(() => {
    if (editing && (!selected || !board.canEdit)) setEditing(false);
  }, [editing, selected, board.canEdit, setEditing]);

  // Draw mode can end mid-stroke (edit rights lost): drop the in-flight ink.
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
    if (!undoMyStroke(note, board)) env.notify('No strokes of yours left to undo');
  };

  const clear = () => {
    const result = requestClear(note, board);
    if (result === 'cleared') {
      setOptimisticStrokes(null);
      setSelectedStrokeIndices(EMPTY_SET);
    }
    setConfirmingClear(result === 'armed');
  };

  // Draw-mode shortcuts. Captured so the board's own single-key tools (H pan,
  // E eraser, Delete card) do not fire while the pen is down.
  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (event) => {
    const target = event.target as Element | null;
    // Fields, menus and dialogs over the board keep their own keys (Escape included).
    if (
      target?.closest?.(
        'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [aria-modal="true"]',
      )
    )
      return;

    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === 'd') {
      if (handleDuplicateSelection()) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // Enter on a focused pen-bar button, link or menu item activates it.
    if (
      event.key === 'Enter' &&
      target?.closest?.('button, a, [role="menuitem"], .idea-sketch__bar')
    )
      return;

    const shortcutTool = TOOL_KEY_SHORTCUTS[key];
    if (event.key === 'Escape' || event.key === 'Enter') {
      exitDrawing();
    } else if (key === 'n' && selectedElementId !== null) {
      setActiveNoteElementId((prev) => (prev === selectedElementId ? null : selectedElementId));
    } else if (shortcutTool) {
      setPrefs({ tool: shortcutTool });
    } else if (key === '1' || key === '2' || key === '3') {
      setPrefs({ size: (Number(key) - 1) as SizeIndex });
    } else if (
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight'
    ) {
      const step = event.shiftKey ? 20 : 5;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      if (!handleNudgeSelection(dx, dy)) return;
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      if (!handleDeleteSelection()) {
        undo();
      }
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  useEffect(() => {
    if (!drawing) return;
    const listener = (event: KeyboardEvent) => keyHandler.current(event);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, [drawing]);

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
      <div
        ref={canvasWrapRef}
        className="idea-sketch__canvas-wrap"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onPointerMove={handleCanvasWrapPointerMove}
        onPointerUp={handleCanvasWrapPointerUp}
        onPointerCancel={handleCanvasWrapPointerUp}
      >
        <svg
          className={drawing ? 'idea-sketch__svg nodrag' : 'idea-sketch__svg'}
          viewBox={`0 0 ${SKETCH_WIDTH} ${viewHeight}`}
          preserveAspectRatio="xMinYMin meet"
          role="img"
          aria-label={
            drawing
              ? 'Drawing canvas'
              : `Sketch with ${strokeCount} ${strokeCount === 1 ? 'stroke' : 'strokes'}`
          }
          data-testid="idea-sketch-canvas"
          onPointerDown={drawing ? onPointerDown : undefined}
          onPointerMove={drawing ? onPointerMove : undefined}
          onPointerUp={drawing ? (event) => finish(event, false) : undefined}
          onPointerCancel={drawing ? (event) => finish(event, true) : undefined}
          // A Shift-line ends in a shift-click; it must not toggle the card out of the selection.
          onClick={(event) => {
            if (drawing) {
              event.stopPropagation();
            } else if (event.target === event.currentTarget) {
              setSelectedElementId(null);
              setSelectedElementIds(new Set());
            }
          }}
        >
          {under ? (
            <image
              className="idea-sketch__underlay"
              href={under.href}
              x={0}
              y={0}
              width={SKETCH_WIDTH}
              height={under.height ?? viewHeight}
              preserveAspectRatio="xMidYMid meet"
            />
          ) : null}
          <SystemElementsLayer
            elements={displayElements}
            selectedId={elementsInteractive ? selectedElementId : null}
            selectedIds={elementsInteractive ? selectedElementIds : undefined}
            activeNoteElementId={activeNoteElementId}
            linterHighlightIds={linterOpen ? architectureTelemetry.flaggedElementIds : undefined}
            chaosFaultIds={chaosFaultIds}
            trafficSimActive={trafficSimActive}
            onSelect={(id) => {
              setSelectedElementId(id);
              if (!id) setSelectedElementIds(new Set());
              if (id) setSelectedStrokeIndices(EMPTY_SET);
            }}
            onOpenNote={(id) => {
              setSelectedElementId(id);
              setSelectedElementIds(new Set([id]));
              setSelectedStrokeIndices(EMPTY_SET);
              setActiveNoteElementId((prev) => (prev === id ? null : id));
            }}
            onHoverElement={setHoveredElementId}
            onPointerDown={handleElementPointerDown}
            onDoubleClick={handleElementDoubleClick}
            onResizePointerDown={handleResizePointerDown}
            onConnectPointerDown={handleConnectPointerDown}
            readOnly={!board.canEdit}
            drawing={drawing && prefs.tool !== 'select'}
          />
          <StrokeLayer
            strokes={displayedStrokes}
            erasing={erasing}
            selectedIndices={selectedStrokeIndices}
            selectable={drawing && prefs.tool === 'select'}
          />
          {live ? <StrokeShape stroke={live} erasing={false} /> : null}
          {snapGuides ? <IdeaSnapGuides snapGuides={snapGuides} viewHeight={viewHeight} /> : null}
          {drawing && strokeSelectionBounds ? (
            <IdeaStrokeSelectionBox
              bounds={strokeSelectionBounds}
              onHandlePointerDown={handleStrokeResizePointerDown}
            />
          ) : null}
          {marqueeBox ? (
            <rect
              className="idea-sketch__marquee"
              x={marqueeBox.x}
              y={marqueeBox.y}
              width={marqueeBox.width}
              height={marqueeBox.height}
              fill="var(--idea-accent)"
              fillOpacity={0.1}
              stroke="var(--idea-accent)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          ) : null}
        </svg>
        <SystemStudioTopBar
          elements={displayElements}
          strokes={activeStrokeStrings}
          activeTemplateId={activeTemplateId}
          activeTemplateVersion={activeTemplateVersion}
          savedVersions={savedVersions}
          activeSavedVersionId={activeSavedVersionId}
          deepThoughtsOpen={deepThoughtsOpen}
          linterOpen={linterOpen}
          trafficSimActive={trafficSimActive}
          chaosModeActive={chaosModeActive}
          gridMode={gridMode}
          readOnly={!board.canEdit}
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
          onToggleChaosMode={() => setChaosModeActive((prev) => !prev)}
          onAutoLayout={handleAutoLayout}
          onOpenQuickInsert={() => setQuickInsertOpen((prev) => !prev)}
          onCycleGridMode={handleCycleGridMode}
          onCopySpec={(kind) =>
            env.notify(
              kind === 'mermaid'
                ? 'Copied Mermaid architecture flowchart to clipboard'
                : 'Copied Staff+ Architecture RFC Markdown to clipboard',
            )
          }
        />
        {!strokeCount && !live && !under && !displayElements.length ? (
          <p className="idea-sketch__empty">{hint}</p>
        ) : null}
        {drawing ? (
          <PenBar
            prefs={prefs}
            setPrefs={setPrefs}
            onColorPick={handleColorPick}
            onSizePick={handleSizePick}
            canUndo={canUndo}
            onUndo={undo}
            confirmingClear={confirmingClear}
            strokeCount={strokeCount}
            onClear={clear}
            onDone={exitDrawing}
            annotatedNodeCount={displayElements.filter(hasSystemNodeAnnotations).length}
            notesOverviewOpen={notesOverviewOpen}
            onToggleNotesOverview={() => setNotesOverviewOpen((prev) => !prev)}
            compactBar={compactBar}
            onToggleCompactBar={() => setCompactBar((prev) => !prev)}
          />
        ) : null}
        {(drawing || selectedElementId !== null || selectedElementIds.size > 0) && hasSelection ? (
          <IdeaCardSelectionHud
            selectedElement={
              selectedElementId !== null
                ? displayElements.find((e) => e.id === selectedElementId)
                : undefined
            }
            selectedCount={selectedElementIds.size}
            activeNoteElementId={activeNoteElementId}
            onToggleNote={() =>
              selectedElementId !== null &&
              setActiveNoteElementId((prev) =>
                prev === selectedElementId ? null : selectedElementId,
              )
            }
            onStepReplicas={handleStepSelectedReplicas}
            onToggleLock={handleToggleSelectedLock}
            onAlign={handleAlignSelected}
            onDuplicate={handleDuplicateSelection}
            onDelete={handleDeleteSelection}
          />
        ) : null}
        <IdeaCardStudioPopovers
          displayElements={displayElements}
          activeStrokeStrings={activeStrokeStrings}
          activeTemplateId={activeTemplateId}
          activeTemplateVersion={activeTemplateVersion}
          savedVersions={savedVersions}
          deepThoughtsOpen={deepThoughtsOpen}
          linterOpen={linterOpen}
          quickInsertOpen={quickInsertOpen}
          activeNoteElementId={activeNoteElementId}
          hoveredElementId={hoveredElementId}
          notesOverviewOpen={notesOverviewOpen}
          size={size}
          viewHeight={viewHeight}
          canEdit={board.canEdit}
          onApplyTemplate={handleApplyTemplate}
          onInjectFault={handleInjectFault}
          onPinCapacityCard={handlePinCapacityCard}
          onCloseDeepThoughts={() => setDeepThoughtsOpen(false)}
          onApplyLintFix={handleApplyLintFix}
          onApplyAllLintFixes={handleApplyAllLintFixes}
          onSelectElement={(id) => {
            setSelectedElementId(id);
            setSelectedElementIds(new Set([id]));
            setSelectedStrokeIndices(EMPTY_SET);
          }}
          onCloseLinter={() => setLinterOpen(false)}
          onAddPrimitive={handleAddPrimitive}
          onCloseQuickInsert={() => setQuickInsertOpen(false)}
          onUpdateElementNote={handleUpdateElementNote}
          onCloseNote={() => setActiveNoteElementId(null)}
          onOpenElementNote={(id) => {
            setSelectedElementId(id);
            setSelectedElementIds(new Set([id]));
            setSelectedStrokeIndices(EMPTY_SET);
            setActiveNoteElementId(id);
          }}
          onCloseNotesOverview={() => setNotesOverviewOpen(false)}
        />
        <IdeaCardInlineInputs
          pendingTextTool={pendingTextTool}
          editingElement={editingElement}
          displayElements={displayElements}
          canvasWidth={size?.width ?? SKETCH_SIZE.width}
          viewHeight={viewHeight}
          onChangePendingText={(value) =>
            setPendingTextTool((prev) => (prev ? { ...prev, value } : null))
          }
          onCommitPendingText={handlePendingTextCommit}
          onCancelPendingText={() => setPendingTextTool(null)}
          onChangeEditingLabel={(label) =>
            setEditingElement((prev) => (prev ? { ...prev, label } : null))
          }
          onCommitRename={handleRenameCommit}
          onCancelRename={() => setEditingElement(null)}
        />
      </div>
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
    const base = count
      ? `Sketch with ${count} ${count === 1 ? 'stroke' : 'strokes'}`
      : 'Empty sketch';
    return typeof note.meta.under === 'string' ? `${base}, drawn over an image` : base;
  },
};
