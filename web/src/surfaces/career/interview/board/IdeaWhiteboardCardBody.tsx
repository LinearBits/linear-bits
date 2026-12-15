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
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { PenTool } from 'lucide-react';
import { IDEA_STROKE_LIMIT } from './ideaBoardDocument';
import { focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import {
  SKETCH_WIDTH,
  buildArrowPoints,
  computeStrokeSignature,
  decodeStrokesReusing,
  encodeStroke,
  resolveStrokeIndexes,
  sameStrokeList,
  scaleStrokeToBox,
  simplifyPoints,
  sketchViewHeight,
  strokeSelectHit,
  strokesHitAlong,
  strokesInBox,
  translateStroke,
  type SketchBox,
  type SketchMode,
  type SketchPoint,
  type SketchStroke,
} from './ideaSketchStrokes';
import { safeSetPointerCapture, safeReleasePointerCapture } from './safePointerCapture';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  createSystemElement,
  decodeSystemElements,
  decodeSystemVersions,
  encodeSystemElements,
  encodeSystemVersions,
  hasSystemNodeAnnotations,
  isSystemPrimitiveType,
  SystemElementsLayer,
  SystemPanel,
  SYSTEM_TEXT_NOTE_ID_PREFIX,
  MAX_LABEL_LENGTH,
  MAX_SYSTEM_VERSIONS,
  type ConnectionPort,
  type ResizeHandle,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from './ideaSystemPrimitives';
import {
  instantiateSystemDesignTemplate,
  type SystemDesignTemplateVersionId,
} from './ideaSystemTemplates';
import type { SystemNodeNotePatch } from './SystemNodeNotePopover';
import type { PinnedCapacityCardSpec } from './CapacityEstimatorPanel';
import {
  alignSystemElements,
  analyzeSystemArchitecture,
  applyArchitectureLintFix,
  autoLayoutSystemElements,
  SystemStudioTopBar,
  type SketchGridMode,
  type SystemAlignMode,
  type SystemArchitectureLintFinding,
} from './SystemDesignStudioTools';
import './idea-node-sketch.css';
import {
  CLEAR_CONFIRM_MS,
  ERASER_RADIUS,
  MIN_STEP,
  SKETCH_FULL_NOTICE,
  SKETCH_SIZES,
  SKETCH_SIZE,
  cardPenColor,
  cardPenSize,
  combinedStrokesBounds,
  computeElementDragSnap,
  computeElementResizeBox,
  computeStrokeResizeBounds,
  myLastStrokeIndex,
  pointFrom,
  portCoordinates,
  readPrefs,
  rememberStroke,
  requestClear,
  savePrefs,
  seededPenPrefs,
  undoMyStroke,
  useCanvasSize,
  type Gesture,
  type PenPrefs,
  type SizeIndex,
  type SketchTool,
} from './whiteboard/whiteboardPrefs';
import { cardViewHeight, underlayOf, type Underlay } from './whiteboard/whiteboardExport';
import {
  EMPTY_SET,
  PenBar,
  SKETCH_TOOLS,
  SketchBadge,
  SketchSettings,
  StrokeLayer,
  StrokeShape,
  sketchActions,
} from './whiteboard/WhiteboardChrome';
import {
  TOOL_KEY_SHORTCUTS,
  applyLiveElementTransform,
  applySystemNodeNotePatch,
  buildToolStrokePoints,
  computeDroppedElementPosition,
  createCenteredElement,
  createPinnedCapacityElement,
  cycleElementReplicas,
  toggleElementLock,
} from './whiteboard/whiteboardSystemActions';
import {
  IdeaCardInlineInputs,
  IdeaCardSelectionHud,
  IdeaCardStudioPopovers,
  IdeaSnapGuides,
  IdeaStrokeSelectionBox,
} from './whiteboard/IdeaWhiteboardOverlays';

export { SKETCH_FULL_NOTICE, SKETCH_TOOLS, type PenPrefs, type SketchTool };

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

  const [liveMoving, setLiveMoving] = useState<{ id: string; x: number; y: number } | null>(null);
  const [liveResizing, setLiveResizing] = useState<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number } | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedElementIds, setSelectedElementIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [selectedStrokeIndices, setSelectedStrokeIndices] =
    useState<ReadonlySet<number>>(EMPTY_SET);
  const [liveStrokeDelta, setLiveStrokeDelta] = useState<{ dx: number; dy: number } | null>(null);
  const [liveStrokeScale, setLiveStrokeScale] = useState<{
    fromBox: SketchBox;
    toBox: SketchBox;
  } | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<SketchBox | null>(null);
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

  const handleUpdateElementNote = useCallback(
    (elementId: string, patch: SystemNodeNotePatch) => {
      if (!board.canEdit) return;
      const next = applySystemNodeNotePatch(sysElements, elementId, patch);
      commitSysElements(next);
    },
    [board.canEdit, sysElements, commitSysElements],
  );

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

  const handleSaveVersionSnapshot = useCallback(() => {
    if (!board.canEdit) return;
    const nextIdx = savedVersions.length + 1;
    const snapshot: SystemCanvasVersionSnapshot = {
      id: `snap-v${nextIdx}-${Date.now().toString(36).slice(-4)}`,
      label: `v${nextIdx} Snapshot`,
      elements: sysElements,
      strokes: [...activeStrokeStrings],
      createdAt: Date.now(),
    };
    const nextVersions = [...savedVersions, snapshot].slice(-MAX_SYSTEM_VERSIONS);
    const encoded = encodeSystemVersions(nextVersions);
    // Not even this snapshot fits: writing null would delete every saved version.
    if (encoded === null) {
      env.notify('This snapshot is too large to save — erase some strokes first');
      return;
    }
    setOptimisticSysVersionsRaw(encoded);
    setActiveSavedVersionId(snapshot.id);
    board.setNoteMeta(note.id, { sysVersions: encoded });
    board.checkpoint();
    env.notify(`Saved architecture snapshot ${snapshot.label}`);
  }, [activeStrokeStrings, board, env, note.id, savedVersions, sysElements]);

  const handleRestoreVersionSnapshot = useCallback(
    (snapshot: SystemCanvasVersionSnapshot) => {
      if (!board.canEdit) return;
      setActiveSavedVersionId(snapshot.id);
      commitSysElements(snapshot.elements);
      commitNextStrokes([...snapshot.strokes]);
      env.notify(`Restored ${snapshot.label}`);
    },
    [board.canEdit, commitNextStrokes, commitSysElements, env],
  );

  const handleApplyLintFix = useCallback(
    (finding: SystemArchitectureLintFinding) => {
      if (!board.canEdit) return;
      const next = applyArchitectureLintFix(sysElements, finding);
      commitSysElements(next);
      setChaosFaultIds(new Set());
      env.notify(`Applied architecture fix: ${finding.fixLabel}`);
    },
    [board.canEdit, commitSysElements, env, sysElements],
  );

  const handleApplyAllLintFixes = useCallback(
    (findings: readonly SystemArchitectureLintFinding[]) => {
      if (!board.canEdit) return;
      let next = [...sysElements];
      for (const f of findings) {
        next = applyArchitectureLintFix(next, f);
      }
      commitSysElements(next);
      setChaosFaultIds(new Set());
      env.notify(`Resolved ${findings.length} architectural findings`);
    },
    [board.canEdit, commitSysElements, env, sysElements],
  );

  const handleAutoLayout = useCallback(() => {
    if (!board.canEdit || sysElements.length === 0) return;
    const next = autoLayoutSystemElements(sysElements, viewHeight);
    commitSysElements(next);
    env.notify('Organized components into Edge → Gateway → Compute → Storage tiers');
  }, [board.canEdit, commitSysElements, env, sysElements, viewHeight]);

  const handleAlignSelected = useCallback(
    (mode: SystemAlignMode) => {
      if (!board.canEdit || selectedElementIds.size < 2) return;
      const next = alignSystemElements(sysElements, selectedElementIds, mode);
      commitSysElements(next);
    },
    [board.canEdit, commitSysElements, selectedElementIds, sysElements],
  );

  const handleInjectFault = useCallback(
    (componentQuery: string, elementIds?: readonly string[]) => {
      if (!board.canEdit || sysElements.length === 0) return;
      const nodes = sysElements.filter((el) => el.type !== 'zone-box');
      const q = componentQuery.toLowerCase();
      const byId = elementIds?.length ? nodes.filter((el) => elementIds.includes(el.id)) : [];
      const targets = byId.length
        ? byId
        : nodes
            .filter(
              (el) =>
                el.label.length > 0 &&
                (el.label.toLowerCase().includes(q) || q.includes(el.label.toLowerCase())),
            )
            .slice(0, 1);
      if (!targets.length) return;
      setChaosFaultIds((prev) => new Set([...prev, ...targets.map((el) => el.id)]));
      setLinterOpen(true);
      env.notify(`Injected chaos fault into ${targets.map((el) => el.label).join(', ')}`);
    },
    [board.canEdit, env, sysElements],
  );

  const handleStepSelectedReplicas = useCallback(() => {
    if (!board.canEdit || !selectedElementId) return;
    const next = cycleElementReplicas(sysElements, selectedElementId);
    commitSysElements(next);
  }, [board.canEdit, commitSysElements, selectedElementId, sysElements]);

  const handleToggleSelectedLock = useCallback(() => {
    if (!board.canEdit || !selectedElementId) return;
    const next = toggleElementLock(sysElements, selectedElementId);
    commitSysElements(next);
  }, [board.canEdit, commitSysElements, selectedElementId, sysElements]);

  const handleCycleGridMode = useCallback(() => {
    const order: SketchGridMode[] = ['dots', 'blueprint', 'iso', 'plain'];
    setGridMode((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length]!;
      if (board.canEdit) {
        board.setNoteMeta(note.id, { grid: next !== 'plain' });
      }
      return next;
    });
  }, [board, note.id]);

  const handleAddPrimitive = useCallback(
    (type: SystemPrimitiveType) => {
      if (!board.canEdit) return;
      const newElem = createCenteredElement(type, sysElements.length, viewHeight);
      const next = [...sysElements, newElem];
      commitSysElements(next);
      setSelectedElementId(newElem.id);
      setSelectedElementIds(new Set([newElem.id]));
      setSelectedStrokeIndices(EMPTY_SET);
    },
    [board.canEdit, commitSysElements, sysElements, viewHeight],
  );

  const handlePinCapacityCard = useCallback(
    (card: PinnedCapacityCardSpec) => {
      if (!board.canEdit) return;
      const nextElem = createPinnedCapacityElement(card, viewHeight);
      const next = [...sysElements, nextElem];
      commitSysElements(next);
      setSelectedElementId(nextElem.id);
      setSelectedElementIds(new Set([nextElem.id]));
      setSelectedStrokeIndices(EMPTY_SET);
    },
    [board.canEdit, commitSysElements, sysElements, viewHeight],
  );

  const handleApplyTemplate = useCallback(
    (templateId: string, versionId?: SystemDesignTemplateVersionId) => {
      if (!board.canEdit) return;
      const instance = instantiateSystemDesignTemplate(templateId, versionId);
      if (!instance) return;
      const snapshot: SystemCanvasVersionSnapshot = {
        id: `${templateId}-${instance.versionId}`,
        label: `${instance.template.name} (${instance.versionId.toUpperCase()})`,
        elements: instance.elements,
        strokes: instance.strokes,
        createdAt: Date.now(),
      };
      const nextVersions = [...savedVersions.filter((v) => v.id !== snapshot.id), snapshot].slice(
        -MAX_SYSTEM_VERSIONS,
      );
      const encodedVers = encodeSystemVersions(nextVersions);
      if (encodedVers !== null) {
        setOptimisticSysVersionsRaw(encodedVers);
        setActiveSavedVersionId(snapshot.id);
        board.setNoteMeta(note.id, {
          sysVersions: encodedVers,
        });
      }
      setActiveTemplateId(templateId);
      setActiveTemplateVersion(instance.versionId);
      setChaosFaultIds(new Set());
      commitSysElements(instance.elements);
      commitNextStrokes(instance.strokes);
      setSelectedElementId(null);
      setSelectedElementIds(new Set());
      setSelectedStrokeIndices(EMPTY_SET);
      env.notify(
        `Loaded ${instance.template.name} (${instance.versionId.toUpperCase()}) architecture template`,
      );
    },
    [board, commitNextStrokes, commitSysElements, env, note.id, savedVersions],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      if (!board.canEdit) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    [board.canEdit],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!board.canEdit) return;
      e.preventDefault();
      const type = e.dataTransfer.getData('application/x-idea-primitive') as SystemPrimitiveType;
      if (!isSystemPrimitiveType(type)) return;

      const svgElem = canvasWrapRef.current?.querySelector('svg');
      const rect =
        svgElem?.getBoundingClientRect() ?? canvasWrapRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;

      const pos = computeDroppedElementPosition(e.clientX, e.clientY, rect, type, viewHeight);
      const newElem = createSystemElement(type, pos.x, pos.y);
      const next = [...sysElements, newElem];
      commitSysElements(next);
      setSelectedElementId(newElem.id);
      setSelectedStrokeIndices(EMPTY_SET);
    },
    [board.canEdit, commitSysElements, sysElements, viewHeight],
  );

  // Whether system elements can be interacted with right now:
  // Either outside draw mode OR inside draw mode when the `Select (V)` tool is active!
  const elementsInteractive = board.canEdit && (!drawing || prefs.tool === 'select');

  const elemDragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    elemX: number;
    elemY: number;
    currentX: number;
    currentY: number;
    moved: boolean;
  } | null>(null);

  const elemResizeRef = useRef<{
    id: string;
    handle: ResizeHandle;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origWidth: number;
    origHeight: number;
    currentX: number;
    currentY: number;
    currentWidth: number;
    currentHeight: number;
    moved: boolean;
  } | null>(null);

  const elemConnectRef = useRef<{
    pointerId: number;
    fromElemId: string;
    startPoint: SketchPoint;
    currentPoint: SketchPoint;
    moved: boolean;
  } | null>(null);

  const handleElementPointerDown = useCallback(
    (e: React.PointerEvent, element: SystemDesignElement) => {
      if (!elementsInteractive) return;
      setSelectedStrokeIndices(EMPTY_SET);
      if (chaosModeActive && element.type !== 'zone-box') {
        setChaosFaultIds((prev) => {
          const next = new Set(prev);
          if (next.has(element.id)) next.delete(element.id);
          else next.add(element.id);
          return next;
        });
        return;
      }
      if (e.shiftKey) {
        setSelectedElementIds((prev) => {
          const next = new Set(prev);
          if (selectedElementId) next.add(selectedElementId);
          if (next.has(element.id)) next.delete(element.id);
          else next.add(element.id);
          return next;
        });
      } else {
        setSelectedElementIds(new Set([element.id]));
      }
      if (element.locked) return;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      elemDragRef.current = {
        id: element.id,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        elemX: element.x,
        elemY: element.y,
        currentX: element.x,
        currentY: element.y,
        moved: false,
      };
    },
    [chaosModeActive, elementsInteractive, selectedElementId],
  );

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent, handle: ResizeHandle, element: SystemDesignElement) => {
      if (!elementsInteractive || element.locked) return;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      elemResizeRef.current = {
        id: element.id,
        handle,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: element.x,
        origY: element.y,
        origWidth: element.width,
        origHeight: element.height,
        currentX: element.x,
        currentY: element.y,
        currentWidth: element.width,
        currentHeight: element.height,
        moved: false,
      };
    },
    [elementsInteractive],
  );

  const handleConnectPointerDown = useCallback(
    (e: React.PointerEvent, port: ConnectionPort, element: SystemDesignElement) => {
      if (!elementsInteractive) return;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      const startPt = portCoordinates(element, port);
      elemConnectRef.current = {
        pointerId: e.pointerId,
        fromElemId: element.id,
        startPoint: startPt,
        currentPoint: startPt,
        moved: false,
      };
      setLive({
        color: prefs.pen,
        size: SKETCH_SIZES.pen[prefs.size],
        mode: 'pen',
        points: [startPt],
      });
    },
    [elementsInteractive, prefs.pen, prefs.size],
  );

  const handleCanvasWrapPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const connect = elemConnectRef.current;
      if (connect && connect.pointerId === e.pointerId) {
        const svgElem = canvasWrapRef.current?.querySelector('svg');
        const rect =
          svgElem?.getBoundingClientRect() ?? canvasWrapRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;
        const pt = pointFrom(rect, e);
        connect.currentPoint = pt;
        if (Math.hypot(pt[0] - connect.startPoint[0], pt[1] - connect.startPoint[1]) >= 8) {
          connect.moved = true;
        }
        setLive({
          color: prefs.pen,
          size: SKETCH_SIZES.pen[prefs.size],
          mode: 'pen',
          points: buildArrowPoints(connect.startPoint, pt, e.shiftKey),
        });
        return;
      }

      const resize = elemResizeRef.current;
      if (resize && resize.pointerId === e.pointerId) {
        const svgElem = canvasWrapRef.current?.querySelector('svg');
        const rect =
          svgElem?.getBoundingClientRect() ?? canvasWrapRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;

        const scale = SKETCH_WIDTH / rect.width;
        const dx = Math.round((e.clientX - resize.startX) * scale);
        const dy = Math.round((e.clientY - resize.startY) * scale);

        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) resize.moved = true;

        const box = computeElementResizeBox(
          { x: resize.origX, y: resize.origY, width: resize.origWidth, height: resize.origHeight },
          resize.handle,
          dx,
          dy,
          viewHeight,
        );
        resize.currentX = box.x;
        resize.currentY = box.y;
        resize.currentWidth = box.width;
        resize.currentHeight = box.height;
        setLiveResizing({
          id: resize.id,
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        });
        return;
      }

      const drag = elemDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const svgElem = canvasWrapRef.current?.querySelector('svg');
      const rect =
        svgElem?.getBoundingClientRect() ?? canvasWrapRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;

      const scale = SKETCH_WIDTH / rect.width;
      const dx = Math.round((e.clientX - drag.startX) * scale);
      const dy = Math.round((e.clientY - drag.startY) * scale);

      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) drag.moved = true;

      const elem = sysElements.find((el) => el.id === drag.id);
      const width = elem?.width ?? 100;
      const height = elem?.height ?? 80;

      const rawX = Math.max(0, Math.min(SKETCH_WIDTH - width, drag.elemX + dx));
      const rawY = Math.max(0, Math.min(viewHeight - height, drag.elemY + dy));
      const snapped = computeElementDragSnap(sysElements, drag.id, rawX, rawY, width, height, {
        tolerance: 5,
        matchTrailingEdges: false,
      });
      const guides: { x?: number; y?: number } = {};
      if (snapped.vertical[0] !== undefined) guides.x = snapped.vertical[0];
      if (snapped.horizontal[0] !== undefined) guides.y = snapped.horizontal[0];
      setSnapGuides(guides.x !== undefined || guides.y !== undefined ? guides : null);

      drag.currentX = snapped.x;
      drag.currentY = snapped.y;
      setLiveMoving({ id: drag.id, x: snapped.x, y: snapped.y });
    },
    [prefs.pen, prefs.size, sysElements, viewHeight],
  );

  const handleCanvasWrapPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const connect = elemConnectRef.current;
      if (connect && connect.pointerId === e.pointerId) {
        elemConnectRef.current = null;
        setLive(null);
        if (connect.moved) {
          let endPt = connect.currentPoint;
          // Snap connector arrow tip to target element edge if released over another element
          const targetElem = sysElements.find(
            (el) =>
              el.id !== connect.fromElemId &&
              el.type !== 'zone-box' &&
              endPt[0] >= el.x - 12 &&
              endPt[0] <= el.x + el.width + 12 &&
              endPt[1] >= el.y - 12 &&
              endPt[1] <= el.y + el.height + 12,
          );
          if (targetElem) {
            const ports: ConnectionPort[] = ['left', 'right', 'top', 'bottom'];
            let bestPort = portCoordinates(targetElem, 'left');
            let bestDist = Infinity;
            for (const p of ports) {
              const coord = portCoordinates(targetElem, p);
              const d = Math.hypot(
                coord[0] - connect.startPoint[0],
                coord[1] - connect.startPoint[1],
              );
              if (d < bestDist) {
                bestDist = d;
                bestPort = coord;
              }
            }
            endPt = bestPort;
          }
          const encoded = encodeStroke({
            color: prefs.pen,
            size: SKETCH_SIZES.pen[prefs.size],
            mode: 'pen',
            points: buildArrowPoints(connect.startPoint, endPt, e.shiftKey),
          });
          if (encoded) {
            board.checkpoint();
            if (board.addStroke(note.id, encoded)) {
              rememberStroke(note.id, encoded);
            }
          }
        }
        return;
      }

      const resize = elemResizeRef.current;
      if (resize && resize.pointerId === e.pointerId) {
        if (resize.moved) {
          const next = sysElements.map((el) =>
            el.id === resize.id
              ? {
                  ...el,
                  x: resize.currentX,
                  y: resize.currentY,
                  width: resize.currentWidth,
                  height: resize.currentHeight,
                }
              : el,
          );
          commitSysElements(next);
        }
        elemResizeRef.current = null;
        setLiveResizing(null);
        return;
      }

      const drag = elemDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (drag.moved) {
        const next = sysElements.map((el) =>
          el.id === drag.id ? { ...el, x: drag.currentX, y: drag.currentY } : el,
        );
        commitSysElements(next);
      }
      elemDragRef.current = null;
      setLiveMoving(null);
      setSnapGuides(null);
    },
    [board, commitSysElements, note.id, prefs.pen, prefs.size, sysElements],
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

  const displayedStrokes = useMemo(() => {
    if (liveStrokeScale && selectedStrokeIndices.size > 0) {
      return strokes.map((s, idx) =>
        s && selectedStrokeIndices.has(idx)
          ? scaleStrokeToBox(s, liveStrokeScale.fromBox, liveStrokeScale.toBox)
          : s,
      );
    }
    if (liveStrokeDelta && selectedStrokeIndices.size > 0) {
      return strokes.map((s, idx) =>
        s && selectedStrokeIndices.has(idx)
          ? translateStroke(s, liveStrokeDelta.dx, liveStrokeDelta.dy)
          : s,
      );
    }
    return strokes;
  }, [strokes, selectedStrokeIndices, liveStrokeDelta, liveStrokeScale]);

  const strokeSelectionBounds = useMemo(
    () => combinedStrokesBounds(displayedStrokes, selectedStrokeIndices),
    [displayedStrokes, selectedStrokeIndices],
  );

  // Recolor or resize currently selected strokes when picking a swatch/size in Select mode
  const handleColorPick = useCallback(
    (color: string, mode: SketchMode) => {
      if (selectedStrokeIndices.size === 0) return;
      const nextEncoded: string[] = [];
      strokes.forEach((s, idx) => {
        if (!s) return;
        const updated = selectedStrokeIndices.has(idx) ? { ...s, color, mode } : s;
        const enc = encodeStroke(updated);
        if (enc) nextEncoded.push(enc);
      });
      commitNextStrokes(nextEncoded);
    },
    [commitNextStrokes, selectedStrokeIndices, strokes],
  );

  const handleSizePick = useCallback(
    (sizeIndex: SizeIndex) => {
      if (selectedStrokeIndices.size === 0) return;
      const nextEncoded: string[] = [];
      strokes.forEach((s, idx) => {
        if (!s) return;
        const updated = selectedStrokeIndices.has(idx)
          ? { ...s, size: SKETCH_SIZES[s.mode][sizeIndex] }
          : s;
        const enc = encodeStroke(updated);
        if (enc) nextEncoded.push(enc);
      });
      commitNextStrokes(nextEncoded);
    },
    [commitNextStrokes, selectedStrokeIndices, strokes],
  );

  const handleDeleteSelection = useCallback(() => {
    let deleted = false;
    if (selectedStrokeIndices.size > 0) {
      const nextEncoded: string[] = [];
      strokes.forEach((s, idx) => {
        if (!s || selectedStrokeIndices.has(idx)) return;
        const enc = encodeStroke(s);
        if (enc) nextEncoded.push(enc);
      });
      commitNextStrokes(nextEncoded);
      setSelectedStrokeIndices(EMPTY_SET);
      deleted = true;
    }
    const elemIdsToDelete = new Set<string>(selectedElementIds);
    if (selectedElementId) elemIdsToDelete.add(selectedElementId);
    if (elemIdsToDelete.size > 0) {
      const next = sysElements.filter((el) => el.locked || !elemIdsToDelete.has(el.id));
      if (next.length !== sysElements.length) {
        commitSysElements(next);
        setSelectedElementId(null);
        setSelectedElementIds(new Set());
        deleted = true;
      }
    }
    return deleted;
  }, [
    commitNextStrokes,
    commitSysElements,
    selectedElementId,
    selectedElementIds,
    selectedStrokeIndices,
    strokes,
    sysElements,
  ]);

  const handleDuplicateSelection = useCallback(() => {
    if (selectedStrokeIndices.size > 0) {
      const nextEncoded = [...activeStrokeStrings];
      const newSelection = new Set<number>();
      for (const idx of selectedStrokeIndices) {
        const s = strokes[idx];
        if (!s) continue;
        const shifted = translateStroke(s, 24, 24);
        const enc = encodeStroke(shifted);
        if (enc) {
          newSelection.add(nextEncoded.length);
          nextEncoded.push(enc);
        }
      }
      commitNextStrokes(nextEncoded);
      setSelectedStrokeIndices(newSelection);
      return true;
    }
    const elemId = selectedElementId ?? [...selectedElementIds][0];
    if (elemId) {
      const orig = sysElements.find((el) => el.id === elemId);
      if (orig) {
        const copy: SystemDesignElement = {
          ...orig,
          id: `elem-${orig.type}-${Math.random().toString(36).slice(2, 9)}`,
          x: Math.min(SKETCH_WIDTH - orig.width, orig.x + 24),
          y: Math.min(viewHeight - orig.height, orig.y + 24),
        };
        commitSysElements([...sysElements, copy]);
        setSelectedElementId(copy.id);
        setSelectedElementIds(new Set([copy.id]));
        return true;
      }
    }
    return false;
  }, [
    activeStrokeStrings,
    commitNextStrokes,
    commitSysElements,
    selectedElementId,
    selectedElementIds,
    selectedStrokeIndices,
    strokes,
    sysElements,
    viewHeight,
  ]);

  const handleNudgeSelection = useCallback(
    (dx: number, dy: number) => {
      if (selectedStrokeIndices.size > 0) {
        const nextEncoded: string[] = [];
        strokes.forEach((s, idx) => {
          if (!s) return;
          const updated = selectedStrokeIndices.has(idx) ? translateStroke(s, dx, dy) : s;
          const enc = encodeStroke(updated);
          if (enc) nextEncoded.push(enc);
        });
        commitNextStrokes(nextEncoded);
        return true;
      }
      if (selectedElementId) {
        const next = sysElements.map((el) =>
          el.id === selectedElementId
            ? {
                ...el,
                x: Math.max(0, Math.min(SKETCH_WIDTH - el.width, el.x + dx)),
                y: Math.max(0, Math.min(viewHeight - el.height, el.y + dy)),
              }
            : el,
        );
        commitSysElements(next);
        return true;
      }
      return false;
    },
    [
      commitNextStrokes,
      commitSysElements,
      selectedElementId,
      selectedStrokeIndices,
      strokes,
      sysElements,
      viewHeight,
    ],
  );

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
  const gesture = useRef<Gesture | null>(null);
  const [live, setLive] = useState<SketchStroke | null>(null);
  const [erasing, setErasing] = useState<ReadonlySet<number>>(EMPTY_SET);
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
    gesture.current = null;
    setLive(null);
    setErasing(EMPTY_SET);
    setSelectedStrokeIndices(EMPTY_SET);
    setMarqueeBox(null);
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
    gesture.current = null;
    setLive(null);
    setErasing(EMPTY_SET);
    setSelectedStrokeIndices(EMPTY_SET);
    setMarqueeBox(null);
  }, [drawing]);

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

  const eraseAlong = (current: Extract<Gesture, { kind: 'erase' }>, to: SketchPoint) => {
    const hits = strokesHitAlong(strokes, current.last, to, ERASER_RADIUS);
    current.last = to;
    let changed = false;
    for (const index of hits) {
      const value = activeStrokeStrings[index];
      if (value !== undefined && !current.hits.has(index)) {
        current.hits.set(index, value);
        changed = true;
      }
    }
    if (changed) setErasing(new Set(current.hits.keys()));
  };

  const handleStrokeResizePointerDown = (event: ReactPointerEvent, handle: ResizeHandle) => {
    if (!strokeSelectionBounds || selectedStrokeIndices.size === 0) return;
    event.preventDefault();
    event.stopPropagation();
    const svg = canvasWrapRef.current?.querySelector('svg');
    if (svg) safeSetPointerCapture(svg, event.pointerId);
    const rect = svg?.getBoundingClientRect();
    if (!rect) return;
    const pt = pointFrom(rect, event);
    gesture.current = {
      kind: 'stroke-resize',
      pointerId: event.pointerId,
      handle,
      start: pt,
      origBox: strokeSelectionBounds,
      currentBox: strokeSelectionBounds,
      indices: [...selectedStrokeIndices],
      moved: false,
    };
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const point = pointFrom(event.currentTarget.getBoundingClientRect(), event);

    if (prefs.tool === 'text') {
      setPendingTextTool({ x: point[0], y: point[1], value: '' });
      return;
    }

    if (prefs.tool === 'select') {
      safeSetPointerCapture(event.currentTarget, event.pointerId);
      // Hit-test strokes from top to bottom (newest first)
      let hitIndex = -1;
      for (let i = strokes.length - 1; i >= 0; i--) {
        const s = strokes[i];
        if (s && strokeSelectHit(s, point, 14)) {
          hitIndex = i;
          break;
        }
      }
      if (hitIndex >= 0) {
        setSelectedElementId(null);
        setSelectedElementIds(new Set());
        let nextIndices: Set<number>;
        if (event.shiftKey) {
          nextIndices = new Set(selectedStrokeIndices);
          if (nextIndices.has(hitIndex)) nextIndices.delete(hitIndex);
          else nextIndices.add(hitIndex);
        } else if (selectedStrokeIndices.has(hitIndex)) {
          nextIndices = new Set(selectedStrokeIndices);
        } else {
          nextIndices = new Set([hitIndex]);
        }
        setSelectedStrokeIndices(nextIndices);
        gesture.current = {
          kind: 'stroke-move',
          pointerId: event.pointerId,
          start: point,
          indices: [...nextIndices],
          dx: 0,
          dy: 0,
          moved: false,
        };
      } else {
        if (!event.shiftKey) {
          setSelectedElementId(null);
          setSelectedElementIds(new Set());
          setSelectedStrokeIndices(EMPTY_SET);
        }
        gesture.current = {
          kind: 'marquee',
          pointerId: event.pointerId,
          start: point,
          current: point,
        };
      }
      return;
    }

    safeSetPointerCapture(event.currentTarget, event.pointerId);
    if (prefs.tool === 'eraser') {
      const next: Gesture = {
        kind: 'erase',
        pointerId: event.pointerId,
        last: point,
        hits: new Map(),
      };
      gesture.current = next;
      eraseAlong(next, point);
      return;
    }
    const mode: SketchMode = prefs.tool === 'highlight' ? 'highlight' : 'pen';
    const style = {
      color: mode === 'highlight' ? prefs.highlight : prefs.pen,
      size: SKETCH_SIZES[mode][prefs.size],
      mode,
    };
    gesture.current = {
      kind: 'draw',
      pointerId: event.pointerId,
      start: point,
      points: [point],
      style,
    };
    setLive({ ...style, points: [point] });
  };

  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const point = pointFrom(rect, event);

    if (current.kind === 'erase') {
      eraseAlong(current, point);
      return;
    }

    if (current.kind === 'stroke-move') {
      const dx = point[0] - current.start[0];
      const dy = point[1] - current.start[1];
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) current.moved = true;
      current.dx = dx;
      current.dy = dy;
      setLiveStrokeDelta({ dx, dy });
      return;
    }

    if (current.kind === 'stroke-resize') {
      const dx = point[0] - current.start[0];
      const dy = point[1] - current.start[1];
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) current.moved = true;
      const toBox = computeStrokeResizeBounds(current.origBox, current.handle, dx, dy, 12);
      current.currentBox = toBox;
      setLiveStrokeScale({ fromBox: current.origBox, toBox });
      return;
    }

    if (current.kind === 'marquee') {
      current.current = point;
      const x = Math.min(current.start[0], point[0]);
      const y = Math.min(current.start[1], point[1]);
      const width = Math.abs(point[0] - current.start[0]);
      const height = Math.abs(point[1] - current.start[1]);
      const box = { x, y, width, height };
      setMarqueeBox(box);
      const hitStrokeIdxs = strokesInBox(strokes, box);
      setSelectedStrokeIndices(new Set(hitStrokeIdxs));
      const hitElemIds = sysElements
        .filter(
          (el) =>
            el.type !== 'zone-box' &&
            el.x + el.width >= x &&
            el.x <= x + width &&
            el.y + el.height >= y &&
            el.y <= y + height,
        )
        .map((el) => el.id);
      setSelectedElementIds(new Set(hitElemIds));
      setSelectedElementId(hitElemIds[0] ?? null);
      return;
    }

    const shapePoints = buildToolStrokePoints(prefs.tool, current.start, point, event.shiftKey);
    if (shapePoints) {
      current.points = shapePoints;
    } else {
      const native = event.nativeEvent as PointerEvent;
      const samples =
        typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : [];
      for (const sample of samples.length ? samples : [event]) {
        const next = pointFrom(rect, sample);
        const last = current.points[current.points.length - 1]!;
        if (Math.hypot(next[0] - last[0], next[1] - last[1]) >= MIN_STEP) current.points.push(next);
      }
    }
    setLive({ ...current.style, points: current.points.slice() });
  };

  const finish = (event: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    event.stopPropagation();
    safeReleasePointerCapture(event.currentTarget, event.pointerId);
    gesture.current = null;

    if (current.kind === 'stroke-move') {
      setLiveStrokeDelta(null);
      if (!cancelled && current.moved) {
        const moveSet = new Set(current.indices);
        const nextEncoded: string[] = [];
        strokes.forEach((s, idx) => {
          if (!s) return;
          const updated = moveSet.has(idx) ? translateStroke(s, current.dx, current.dy) : s;
          const enc = encodeStroke(updated);
          if (enc) nextEncoded.push(enc);
        });
        commitNextStrokes(nextEncoded);
      }
      return;
    }

    if (current.kind === 'stroke-resize') {
      setLiveStrokeScale(null);
      if (!cancelled && current.moved) {
        const resizeSet = new Set(current.indices);
        const nextEncoded: string[] = [];
        strokes.forEach((s, idx) => {
          if (!s) return;
          const updated = resizeSet.has(idx)
            ? scaleStrokeToBox(s, current.origBox, current.currentBox)
            : s;
          const enc = encodeStroke(updated);
          if (enc) nextEncoded.push(enc);
        });
        commitNextStrokes(nextEncoded);
      }
      return;
    }

    if (current.kind === 'marquee') {
      setMarqueeBox(null);
      return;
    }

    if (current.kind === 'erase') {
      setErasing(EMPTY_SET);
      if (cancelled || !current.hits.size) return;
      board.checkpoint();
      const hitValues = [...current.hits.values()];
      const signatures = hitValues.map(computeStrokeSignature);
      const resolved = resolveStrokeIndexes(
        activeStrokeStrings,
        [...current.hits].map(([index, value]) => ({ index, value })),
      );

      if (typeof (board as any).removeStrokesBySignatures === 'function') {
        (board as any).removeStrokesBySignatures(note.id, signatures);
      } else {
        board.removeStrokes(note.id, resolved);
      }
      return;
    }
    setLive(null);
    if (cancelled) return;
    const isShape =
      prefs.tool === 'rectangle' ||
      prefs.tool === 'diamond' ||
      prefs.tool === 'ellipse' ||
      prefs.tool === 'arrow' ||
      prefs.tool === 'line';
    const points =
      isShape || current.points.length <= 2 ? current.points : simplifyPoints(current.points, 1.2);
    const encoded = encodeStroke({ ...current.style, points });
    if (!encoded) return;
    board.checkpoint();
    if (board.addStroke(note.id, encoded)) {
      rememberStroke(note.id, encoded);
    } else {
      env.notify(
        activeStrokeStrings.length >= IDEA_STROKE_LIMIT
          ? `This sketch is full (${IDEA_STROKE_LIMIT} strokes) — erase some or start a new sketch`
          : 'That stroke could not be saved',
      );
    }
  };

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
  icon: PenTool,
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
