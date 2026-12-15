import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { cn } from '@/lib/utils/cn';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import {
  SKETCH_WIDTH,
  buildArrowPoints,
  resolveStrokeIndexes,
  decodeStrokesReusing,
  encodeStroke,
  sameStrokeList,
  scaleStrokeToBox,
  singleStrokeBounds,
  sketchViewHeight,
  strokePath,
  strokeSelectHit,
  strokesHitAlong,
  strokesInBox,
  translateStroke,
  migrateLegacyWhiteboardPayload,
  type SketchMode,
  type SketchPoint,
  type SketchStroke,
} from './ideaSketchStrokes';
import { safeSetPointerCapture, safeReleasePointerCapture } from './safePointerCapture';
import {
  createSystemElement,
  encodeSystemElements,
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
  analyzeSystemArchitecture,
  applyArchitectureLintFix,
  autoLayoutSystemElements,
  SystemArchitectureLinterPopover,
  SystemDeepThoughtsDrawer,
  SystemQuickInsertPalette,
  SystemStudioTopBar,
  type SketchGridMode,
  type SystemArchitectureLintFinding,
} from './SystemDesignStudioTools';
import { EMPTY_SET, StrokeLayer, StrokeShape } from './whiteboard/WhiteboardChrome';
import {
  CLEAR_CONFIRM_MS,
  DEFAULT_PREFS,
  ERASER_RADIUS,
  MIN_STEP,
  SKETCH_HIGHLIGHT_COLORS,
  SKETCH_PEN_COLORS,
  SKETCH_SIZES,
  computeElementDragSnap,
  computeElementResizeBox,
  computeStrokeResizeBounds,
  pointFrom,
  portCoordinates,
  type PenPrefs,
  type SizeIndex,
} from './whiteboard/whiteboardPrefs';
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
  UNDO_COALESCE_MS,
  isSurfaceKeyTarget,
  mergePendingWhiteboard,
  undoWhiteboardStep,
  whiteboardPayload,
  whiteboardUndoStep,
  type CollaboratorPointer,
  type NativeGesture as Gesture,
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
  const [liveMoving, setLiveMoving] = useState<{ id: string; x: number; y: number } | null>(null);
  const [liveResizing, setLiveResizing] = useState<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [liveConnecting, setLiveConnecting] = useState<{
    from: SketchPoint;
    to: SketchPoint;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{
    vertical: number[];
    horizontal: number[];
  } | null>(null);
  const [selectBox, setSelectBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  const [live, setLive] = useState<SketchStroke | null>(null);
  const [erasing, setErasing] = useState<ReadonlySet<number>>(EMPTY_SET);
  const [confirmingClear, setConfirmingClear] = useState(false);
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

  // Snapshot numbers only grow: the list is capped, so its length repeats.
  const snapshotSeqRef = useRef(0);

  const handleSaveVersionSnapshot = useCallback(() => {
    if (readOnly) return;
    const nextIdx = ++snapshotSeqRef.current;
    const snapshot: SystemCanvasVersionSnapshot = {
      id: `snap-v${nextIdx}-${Date.now().toString(36).slice(-4)}`,
      label: `v${nextIdx} Snapshot`,
      elements: sysElements,
      strokes: [...rawStrokes],
      createdAt: Date.now(),
    };
    setSavedVersions((prev) => [...prev, snapshot].slice(-MAX_SYSTEM_VERSIONS));
    setActiveSavedVersionId(snapshot.id);
  }, [readOnly, sysElements, rawStrokes]);

  /**
   * Before a template or version replaces the canvas: the diagram on it goes
   * into the saved versions (unless it is the saved version it was opened from,
   * unchanged), so it can be brought back after later edits.
   */
  const keepDiagramAsVersion = useCallback(() => {
    if (!sysElements.length && !rawStrokes.length) return;
    const open = savedVersions.find((version) => version.id === activeSavedVersionId);
    if (
      open &&
      sameStrokeList(open.strokes, rawStrokes) &&
      encodeSystemElements(open.elements) === encodeSystemElements(sysElements)
    )
      return;
    const nextIdx = ++snapshotSeqRef.current;
    const snapshot: SystemCanvasVersionSnapshot = {
      id: `snap-v${nextIdx}-${Date.now().toString(36).slice(-4)}`,
      label: `v${nextIdx} Snapshot`,
      elements: sysElements,
      strokes: [...rawStrokes],
      createdAt: Date.now(),
    };
    setSavedVersions((prev) => [...prev, snapshot].slice(-MAX_SYSTEM_VERSIONS));
  }, [sysElements, rawStrokes, savedVersions, activeSavedVersionId]);

  const handleRestoreVersionSnapshot = useCallback(
    (snapshot: SystemCanvasVersionSnapshot) => {
      if (readOnly) return;
      keepDiagramAsVersion();
      setActiveSavedVersionId(snapshot.id);
      setSysElements([...snapshot.elements]);
      setRawStrokes([...snapshot.strokes]);
      emitChange([...snapshot.strokes], [...snapshot.elements]);
    },
    [readOnly, keepDiagramAsVersion, emitChange],
  );

  const handleApplyLintFix = useCallback(
    (finding: SystemArchitectureLintFinding) => {
      if (readOnly) return;
      const next = applyArchitectureLintFix(sysElements, finding);
      setSysElements(next);
      setChaosFaultIds(new Set());
      emitChange(rawStrokes, next);
    },
    [readOnly, sysElements, rawStrokes, emitChange],
  );

  const handleApplyAllLintFixes = useCallback(
    (findings: readonly SystemArchitectureLintFinding[]) => {
      if (readOnly) return;
      let next = [...sysElements];
      for (const f of findings) {
        next = applyArchitectureLintFix(next, f);
      }
      setSysElements(next);
      setChaosFaultIds(new Set());
      emitChange(rawStrokes, next);
    },
    [readOnly, sysElements, rawStrokes, emitChange],
  );

  const handleAutoLayout = useCallback(() => {
    if (readOnly || sysElements.length === 0) return;
    const next = autoLayoutSystemElements(sysElements, viewHeight);
    setSysElements(next);
    emitChange(rawStrokes, next);
  }, [readOnly, sysElements, viewHeight, rawStrokes, emitChange]);

  const handleInjectFault = useCallback(
    (componentQuery: string, elementIds?: readonly string[]) => {
      if (readOnly || sysElements.length === 0) return;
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
    },
    [readOnly, sysElements],
  );

  const handleStepSelectedReplicas = useCallback(() => {
    if (readOnly || !selectedElementId) return;
    const next = cycleElementReplicas(sysElements, selectedElementId);
    setSysElements(next);
    emitChange(rawStrokes, next);
  }, [readOnly, selectedElementId, sysElements, rawStrokes, emitChange]);

  const handleToggleSelectedLock = useCallback(() => {
    if (readOnly || !selectedElementId) return;
    const next = toggleElementLock(sysElements, selectedElementId);
    setSysElements(next);
    emitChange(rawStrokes, next);
  }, [readOnly, selectedElementId, sysElements, rawStrokes, emitChange]);

  const handleCycleGridMode = useCallback(() => {
    const order: SketchGridMode[] = ['dots', 'blueprint', 'iso', 'plain'];
    setGridMode((prev) => order[(order.indexOf(prev) + 1) % order.length]!);
  }, []);

  // Add primitive via left panel click
  const handleAddPrimitive = useCallback(
    (type: SystemPrimitiveType) => {
      if (readOnly) return;
      const newElem = createCenteredElement(type, sysElements.length, viewHeight);
      const next = [...sysElements, newElem];
      setSysElements(next);
      setSelectedElementId(newElem.id);
      setSelectedStrokeIdx(null);
      setPrefsState((p) => ({ ...p, tool: 'select' }));
      emitChange(rawStrokes, next);
    },
    [readOnly, sysElements, viewHeight, rawStrokes, emitChange],
  );

  const handlePinCapacityCard = useCallback(
    (card: PinnedCapacityCardSpec) => {
      if (readOnly) return;
      const nextElem = createPinnedCapacityElement(card, viewHeight);
      const next = [...sysElements, nextElem];
      setSysElements(next);
      setSelectedElementId(nextElem.id);
      setSelectedStrokeIdx(null);
      emitChange(rawStrokes, next);
    },
    [readOnly, sysElements, viewHeight, rawStrokes, emitChange],
  );

  const handleApplyTemplate = useCallback(
    (templateId: string, versionId?: SystemDesignTemplateVersionId) => {
      if (readOnly) return;
      const instantiated = instantiateSystemDesignTemplate(templateId, versionId);
      if (!instantiated) return;
      keepDiagramAsVersion();
      const snapshot: SystemCanvasVersionSnapshot = {
        id: `${templateId}-${instantiated.versionId}`,
        label: `${instantiated.template.name} (${instantiated.versionId.toUpperCase()})`,
        elements: instantiated.elements,
        strokes: instantiated.strokes,
        createdAt: Date.now(),
      };
      setSavedVersions((prev) =>
        [...prev.filter((v) => v.id !== snapshot.id), snapshot].slice(-MAX_SYSTEM_VERSIONS),
      );
      setActiveSavedVersionId(snapshot.id);
      setActiveTemplateId(templateId);
      setActiveTemplateVersion(instantiated.versionId);
      setChaosFaultIds(new Set());
      setSysElements(instantiated.elements);
      setRawStrokes(instantiated.strokes);
      setSelectedElementId(null);
      setSelectedStrokeIdx(null);
      setPrefsState((p) => ({ ...p, tool: 'select' }));
      emitChange(instantiated.strokes, instantiated.elements);
    },
    [readOnly, keepDiagramAsVersion, emitChange],
  );

  // Drag and drop primitives from left panel
  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      if (readOnly) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    [readOnly],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (readOnly) return;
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
      setSysElements(next);
      setSelectedElementId(newElem.id);
      setPrefsState((p) => ({ ...p, tool: 'select' }));
      emitChange(rawStrokes, next);
    },
    [readOnly, sysElements, viewHeight, rawStrokes, emitChange],
  );

  // Drag element movement & 4-corner resizing refs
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

  const connectDragRef = useRef<{
    pointerId: number;
    from: SketchPoint;
    to: SketchPoint;
    moved: boolean;
  } | null>(null);

  const strokeResizeRef = useRef<{
    strokeIndex: number;
    origRaw: string;
    handle: ResizeHandle;
    pointerId: number;
    startX: number;
    startY: number;
    origStroke: SketchStroke;
    origBox: { x: number; y: number; width: number; height: number };
    currentStroke: SketchStroke;
    moved: boolean;
  } | null>(null);

  const handleElementPointerDown = useCallback(
    (e: React.PointerEvent, element: SystemDesignElement) => {
      if (readOnly || drawing) return;
      setSelectedStrokeIdx(null);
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
    [readOnly, drawing],
  );

  const handleResizePointerDown = useCallback(
    (e: React.PointerEvent, handle: ResizeHandle, element: SystemDesignElement) => {
      if (readOnly || drawing || element.locked) return;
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
    [readOnly, drawing],
  );

  const handleConnectPointerDown = useCallback(
    (e: React.PointerEvent, port: ConnectionPort, element: SystemDesignElement) => {
      if (readOnly || drawing) return;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      const from = portCoordinates(element, port);
      connectDragRef.current = {
        pointerId: e.pointerId,
        from,
        to: from,
        moved: false,
      };
      setLiveConnecting({ from, to: from });
    },
    [readOnly, drawing],
  );

  const handleStrokeResizePointerDown = useCallback(
    (e: React.PointerEvent, handle: ResizeHandle) => {
      if (readOnly || drawing || selectedStrokeIdx === null) return;
      const origStroke = strokes[selectedStrokeIdx];
      const origRaw = rawStrokes[selectedStrokeIdx];
      if (!origStroke || origRaw === undefined) return;
      const origBox = singleStrokeBounds(origStroke);
      e.preventDefault();
      e.stopPropagation();
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      strokeResizeRef.current = {
        strokeIndex: selectedStrokeIdx,
        origRaw,
        handle,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origStroke,
        origBox,
        currentStroke: origStroke,
        moved: false,
      };
    },
    [readOnly, drawing, selectedStrokeIdx, strokes, rawStrokes],
  );

  const handleCanvasWrapPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const connect = connectDragRef.current;
      if (connect && connect.pointerId === e.pointerId) {
        const svgElem = canvasWrapRef.current?.querySelector('svg');
        const rect =
          svgElem?.getBoundingClientRect() ?? canvasWrapRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;
        const scale = SKETCH_WIDTH / rect.width;
        let toX = Math.max(0, Math.min(SKETCH_WIDTH, Math.round((e.clientX - rect.left) * scale)));
        let toY = Math.max(0, Math.min(viewHeight, Math.round((e.clientY - rect.top) * scale)));

        for (const el of sysElements) {
          if (el.type === 'zone-box') continue;
          if (
            toX >= el.x - 16 &&
            toX <= el.x + el.width + 16 &&
            toY >= el.y - 16 &&
            toY <= el.y + el.height + 16
          ) {
            const ports: SketchPoint[] = [
              [Math.round(el.x + el.width / 2), el.y],
              [el.x + el.width, Math.round(el.y + el.height / 2)],
              [Math.round(el.x + el.width / 2), el.y + el.height],
              [el.x, Math.round(el.y + el.height / 2)],
            ];
            let bestPort = ports[0]!;
            let bestDist = Infinity;
            for (const p of ports) {
              const d = Math.hypot(p[0] - toX, p[1] - toY);
              if (d < bestDist) {
                bestDist = d;
                bestPort = p;
              }
            }
            toX = bestPort[0];
            toY = bestPort[1];
            break;
          }
        }

        const to: SketchPoint = [toX, toY];
        if (Math.hypot(to[0] - connect.from[0], to[1] - connect.from[1]) > 8) {
          connect.moved = true;
        }
        connect.to = to;
        setLiveConnecting({ from: connect.from, to });
        return;
      }

      const strokeResize = strokeResizeRef.current;
      if (strokeResize && strokeResize.pointerId === e.pointerId) {
        const svgElem = canvasWrapRef.current?.querySelector('svg');
        const rect =
          svgElem?.getBoundingClientRect() ?? canvasWrapRef.current?.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;

        const scale = SKETCH_WIDTH / rect.width;
        const dx = Math.round((e.clientX - strokeResize.startX) * scale);
        const dy = Math.round((e.clientY - strokeResize.startY) * scale);
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) strokeResize.moved = true;

        const nextBox = computeStrokeResizeBounds(
          strokeResize.origBox,
          strokeResize.handle,
          dx,
          dy,
        );
        const scaled = scaleStrokeToBox(strokeResize.origStroke, strokeResize.origBox, nextBox);
        strokeResize.currentStroke = scaled;
        setLiveStrokeOverride({ index: strokeResize.strokeIndex, stroke: scaled });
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
        tolerance: 6,
        matchTrailingEdges: true,
      });
      setSnapGuides(
        snapped.vertical.length || snapped.horizontal.length
          ? { vertical: snapped.vertical, horizontal: snapped.horizontal }
          : null,
      );

      drag.currentX = snapped.x;
      drag.currentY = snapped.y;
      setLiveMoving({ id: drag.id, x: snapped.x, y: snapped.y });
    },
    [sysElements, viewHeight],
  );

  const handleCanvasWrapPointerUp = useCallback(
    (e: React.PointerEvent) => {
      const connect = connectDragRef.current;
      if (connect && connect.pointerId === e.pointerId) {
        connectDragRef.current = null;
        setLiveConnecting(null);
        if (connect.moved) {
          const arrowPts = buildArrowPoints(connect.from, connect.to, false);
          const encoded = encodeStroke({
            color: prefs.pen,
            size: SKETCH_SIZES.pen[0],
            mode: 'pen',
            points: arrowPts,
          });
          if (encoded) {
            const next = [...rawStrokes, encoded];
            setRawStrokes(next);
            emitChange(next, sysElements);
          }
        }
        return;
      }

      const strokeResize = strokeResizeRef.current;
      if (strokeResize && strokeResize.pointerId === e.pointerId) {
        strokeResizeRef.current = null;
        setLiveStrokeOverride(null);
        if (strokeResize.moved) {
          const encoded = encodeStroke(strokeResize.currentStroke);
          // Found by value: a peer's edit may have shifted the list since the grab.
          const at = resolveStrokeIndexes(rawStrokes, [
            { index: strokeResize.strokeIndex, value: strokeResize.origRaw },
          ])[0];
          if (encoded && at !== undefined) {
            const next = rawStrokes.map((raw, idx) => (idx === at ? encoded : raw));
            setRawStrokes(next);
            emitChange(next, sysElements);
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
          setSysElements(next);
          emitChange(rawStrokes, next);
        }
        elemResizeRef.current = null;
        setLiveResizing(null);
        return;
      }

      const drag = elemDragRef.current;
      if (drag && drag.pointerId === e.pointerId) {
        if (drag.moved) {
          const next = sysElements.map((el) =>
            el.id === drag.id ? { ...el, x: drag.currentX, y: drag.currentY } : el,
          );
          setSysElements(next);
          emitChange(rawStrokes, next);
        }
        elemDragRef.current = null;
        setLiveMoving(null);
        setSnapGuides(null);
      }
    },
    [sysElements, rawStrokes, prefs.pen, emitChange],
  );

  // A cancelled touch drag or resize reverts instead of committing.
  const handleCanvasWrapPointerCancel = useCallback((e: React.PointerEvent) => {
    if (connectDragRef.current?.pointerId === e.pointerId) {
      connectDragRef.current = null;
      setLiveConnecting(null);
    }
    if (strokeResizeRef.current?.pointerId === e.pointerId) {
      strokeResizeRef.current = null;
      setLiveStrokeOverride(null);
    }
    if (elemResizeRef.current?.pointerId === e.pointerId) {
      elemResizeRef.current = null;
      setLiveResizing(null);
    }
    if (elemDragRef.current?.pointerId === e.pointerId) {
      elemDragRef.current = null;
      setLiveMoving(null);
      setSnapGuides(null);
    }
  }, []);

  const handleDuplicateSelection = useCallback(() => {
    if (readOnly) return;
    if (selectedElementId !== null) {
      const target = sysElements.find((el) => el.id === selectedElementId);
      if (!target) return;
      const cloned = createSystemElement(
        target.type,
        Math.min(SKETCH_WIDTH - target.width, target.x + 24),
        Math.min(viewHeight - target.height, target.y + 24),
        target.label,
      );
      // The copy keeps the node's spec (notes, telemetry, protocol); the
      // comment thread and lock belong to the original.
      const { comments: _comments, locked: _locked, ...spec } = target;
      const copy: SystemDesignElement = { ...spec, id: cloned.id, x: cloned.x, y: cloned.y };
      const next = [...sysElements, copy];
      setSysElements(next);
      setSelectedElementId(copy.id);
      emitChange(rawStrokes, next);
      return;
    }
    if (selectedStrokeIdx !== null) {
      const target = strokes[selectedStrokeIdx];
      if (!target) return;
      const shifted = translateStroke(target, 24, 24);
      const encoded = encodeStroke(shifted);
      if (!encoded) return;
      const next = [...rawStrokes, encoded];
      setRawStrokes(next);
      setSelectedStrokeIdx(next.length - 1);
      emitChange(next, sysElements);
    }
  }, [
    readOnly,
    selectedElementId,
    selectedStrokeIdx,
    sysElements,
    viewHeight,
    rawStrokes,
    strokes,
    emitChange,
  ]);

  const handleDeleteSelection = useCallback(() => {
    if (readOnly) return;
    if (selectedElementId !== null) {
      const targetElem = sysElements.find((el) => el.id === selectedElementId);
      if (targetElem?.locked) return;
      const next = sysElements.filter((el) => el.id !== selectedElementId);
      setSysElements(next);
      if (activeNoteElementId === selectedElementId) setActiveNoteElementId(null);
      setSelectedElementId(null);
      emitChange(rawStrokes, next);
    } else if (selectedStrokeIdx !== null) {
      const next = rawStrokes.filter((_, i) => i !== selectedStrokeIdx);
      setRawStrokes(next);
      setSelectedStrokeIdx(null);
      emitChange(next, sysElements);
    }
  }, [
    readOnly,
    selectedElementId,
    activeNoteElementId,
    selectedStrokeIdx,
    sysElements,
    rawStrokes,
    emitChange,
  ]);

  const handleUpdateElementNote = useCallback(
    (elementId: string, patch: SystemNodeNotePatch) => {
      if (readOnly) return;
      const next = applySystemNodeNotePatch(sysElements, elementId, patch);
      setSysElements(next);
      emitChange(rawStrokes, next, `note:${elementId}`);
    },
    [readOnly, sysElements, rawStrokes, emitChange],
  );

  // Scoped Delete/Backspace, Cmd/Ctrl+D duplicate, N for node notes, and arrow-key nudge
  useEffect(() => {
    if ((selectedElementId === null && selectedStrokeIdx === null) || readOnly || drawing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isSurfaceKeyTarget(rootRef.current, e.target)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        e.stopPropagation();
        handleDuplicateSelection();
        return;
      }
      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'n' &&
        selectedElementId !== null
      ) {
        e.preventDefault();
        e.stopPropagation();
        setActiveNoteElementId((prev) => (prev === selectedElementId ? null : selectedElementId));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteSelection();
      } else if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        if (selectedElementId !== null) {
          const next = sysElements.map((el) =>
            el.id === selectedElementId
              ? {
                  ...el,
                  x: Math.max(0, Math.min(SKETCH_WIDTH - el.width, el.x + dx)),
                  y: Math.max(0, Math.min(viewHeight - el.height, el.y + dy)),
                }
              : el,
          );
          setSysElements(next);
          emitChange(rawStrokes, next);
        } else if (selectedStrokeIdx !== null) {
          const target = strokes[selectedStrokeIdx];
          if (target) {
            const encoded = encodeStroke(translateStroke(target, dx, dy));
            if (encoded) {
              const next = rawStrokes.map((raw, idx) =>
                idx === selectedStrokeIdx ? encoded : raw,
              );
              setRawStrokes(next);
              emitChange(next, sysElements);
            }
          }
        }
      } else if (e.key === 'Escape') {
        setActiveNoteElementId(null);
        setSelectedElementId(null);
        setSelectedStrokeIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedElementId,
    selectedStrokeIdx,
    sysElements,
    rawStrokes,
    strokes,
    viewHeight,
    readOnly,
    drawing,
    emitChange,
    handleDuplicateSelection,
    handleDeleteSelection,
  ]);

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

  // Drawing gesture state
  const gesture = useRef<Gesture | null>(null);

  const eraseAlong = (current: Extract<Gesture, { kind: 'erase' }>, to: SketchPoint) => {
    const hits = strokesHitAlong(strokes, current.last, to, ERASER_RADIUS);
    current.last = to;
    let changed = false;
    for (const index of hits) {
      const value = rawStrokes[index];
      if (value !== undefined && !current.hits.has(index)) {
        current.hits.set(index, value);
        changed = true;
      }
    }
    if (changed) setErasing(new Set(current.hits.keys()));
  };

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || readOnly) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = pointFrom(rect, event);

    if (prefs.tool === 'select') {
      let hitIdx = -1;
      for (let i = strokes.length - 1; i >= 0; i--) {
        const s = strokes[i];
        if (s && strokeSelectHit(s, point, 14)) {
          hitIdx = i;
          break;
        }
      }
      if (hitIdx >= 0) {
        const hitStroke = strokes[hitIdx];
        const hitRaw = rawStrokes[hitIdx];
        if (hitStroke && hitRaw !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          safeSetPointerCapture(event.currentTarget, event.pointerId);
          setSelectedElementId(null);
          setSelectedStrokeIdx(hitIdx);
          gesture.current = {
            kind: 'move-stroke',
            pointerId: event.pointerId,
            strokeIndex: hitIdx,
            origRaw: hitRaw,
            startPoint: point,
            origStroke: hitStroke,
            latest: null,
            moved: false,
          };
          return;
        }
      }
      setSelectedElementId(null);
      setSelectedStrokeIdx(null);
      event.preventDefault();
      event.stopPropagation();
      safeSetPointerCapture(event.currentTarget, event.pointerId);
      gesture.current = {
        kind: 'select-box',
        pointerId: event.pointerId,
        start: point,
        current: point,
      };
      setSelectBox({ x: point[0], y: point[1], width: 0, height: 0 });
      return;
    }

    if (prefs.tool === 'text') {
      event.preventDefault();
      event.stopPropagation();
      const newElem: SystemDesignElement = {
        ...createSystemElement(
          'zone-box',
          Math.max(0, Math.min(SKETCH_WIDTH - 140, point[0] - 70)),
          Math.max(0, Math.min(viewHeight - 44, point[1] - 22)),
          'Text note',
        ),
        id: `${SYSTEM_TEXT_NOTE_ID_PREFIX}${Math.random().toString(36).slice(2, 9)}`,
        width: 140,
        height: 44,
      };
      const next = [...sysElements, newElem];
      setSysElements(next);
      setSelectedElementId(newElem.id);
      setSelectedStrokeIdx(null);
      setEditingId(newElem.id);
      setEditingLabel(newElem.label);
      setPrefsState((p) => ({ ...p, tool: 'select' }));
      emitChange(rawStrokes, next);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    safeSetPointerCapture(event.currentTarget, event.pointerId);
    onPointerUpdate?.({ pointer: { x: point[0], y: point[1] }, button: 'down' });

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
    const rect = event.currentTarget.getBoundingClientRect();
    const point = pointFrom(rect, event);
    onPointerUpdate?.({ pointer: { x: point[0], y: point[1] }, button: 'up' });

    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    event.stopPropagation();

    if (current.kind === 'select-box') {
      current.current = point;
      const minX = Math.min(current.start[0], point[0]);
      const minY = Math.min(current.start[1], point[1]);
      const width = Math.abs(point[0] - current.start[0]);
      const height = Math.abs(point[1] - current.start[1]);
      setSelectBox({ x: minX, y: minY, width, height });
      return;
    }

    if (current.kind === 'move-stroke') {
      const dx = point[0] - current.startPoint[0];
      const dy = point[1] - current.startPoint[1];
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        current.moved = true;
      }
      current.latest = translateStroke(current.origStroke, dx, dy);
      setLiveStrokeOverride({ index: current.strokeIndex, stroke: current.latest });
      return;
    }

    if (current.kind === 'erase') {
      eraseAlong(current, point);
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
    if (current.kind === 'select-box') {
      const minX = Math.min(current.start[0], current.current[0]);
      const minY = Math.min(current.start[1], current.current[1]);
      const maxX = Math.max(current.start[0], current.current[0]);
      const maxY = Math.max(current.start[1], current.current[1]);
      setSelectBox(null);
      if (cancelled || (maxX - minX < 6 && maxY - minY < 6)) return;

      const hitElem = sysElements.find(
        (el) => el.x < maxX && el.x + el.width > minX && el.y < maxY && el.y + el.height > minY,
      );
      if (hitElem) {
        setSelectedElementId(hitElem.id);
        setSelectedStrokeIdx(null);
        return;
      }
      const hitStrokes = strokesInBox(strokes, {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
      });
      if (hitStrokes.length > 0) {
        setSelectedStrokeIdx(hitStrokes[hitStrokes.length - 1]!);
        setSelectedElementId(null);
      }
      return;
    }

    if (current.kind === 'move-stroke') {
      setLiveStrokeOverride(null);
      if (cancelled || !current.moved || !current.latest) return;
      const encoded = encodeStroke(current.latest);
      // Found by value: a peer's edit may have shifted the list since the grab.
      const at = resolveStrokeIndexes(rawStrokes, [
        { index: current.strokeIndex, value: current.origRaw },
      ])[0];
      if (!encoded || at === undefined) return;
      const next = rawStrokes.map((raw, idx) => (idx === at ? encoded : raw));
      setRawStrokes(next);
      emitChange(next, sysElements);
      return;
    }
    if (current.kind === 'erase') {
      setErasing(EMPTY_SET);
      if (cancelled || !current.hits.size) return;
      // Indexes were recorded during the gesture; a remote update may have
      // shifted them since, so each hit is re-found by value.
      const removed = new Set(
        resolveStrokeIndexes(
          rawStrokes,
          [...current.hits].map(([index, value]) => ({ index, value })),
        ),
      );
      const next = rawStrokes.filter((_, i) => !removed.has(i));
      setRawStrokes(next);
      emitChange(next, sysElements);
      return;
    }
    setLive(null);
    if (cancelled || current.points.length < 2) return;
    const encoded = encodeStroke({
      color: current.style.color,
      size: current.style.size,
      mode: current.style.mode,
      points: current.points,
    });
    if (!encoded) return;
    const next = [...rawStrokes, encoded];
    setRawStrokes(next);
    emitChange(next, sysElements);
  };

  const onPointerUp = (e: ReactPointerEvent<SVGSVGElement>) => finish(e, false);
  const onPointerCancel = (e: ReactPointerEvent<SVGSVGElement>) => finish(e, true);

  const handleUndo = useCallback(() => {
    const step = undoStack[undoStack.length - 1];
    if (!step) return;
    setUndoStack((u) => u.slice(0, -1));
    const next = undoWhiteboardStep({ strokes: rawStrokes, sysElements }, step);
    setRawStrokes(next.strokes);
    setSysElements(next.sysElements);
    setSelectedStrokeIdx(null);
    setSelectedElementId((id) => (id && next.sysElements.some((el) => el.id === id) ? id : null));
    emitChange(next.strokes, next.sysElements, false);
  }, [undoStack, rawStrokes, sysElements, emitChange]);

  const handleClear = useCallback(() => {
    if (!confirmingClear) {
      setConfirmingClear(true);
      return;
    }
    setConfirmingClear(false);
    setRawStrokes([]);
    setSysElements([]);
    setSelectedElementId(null);
    setSelectedStrokeIdx(null);
    setActiveNoteElementId(null);
    emitChange([], []);
  }, [confirmingClear, emitChange]);

  useEffect(() => {
    if (!confirmingClear) return;
    const timer = window.setTimeout(() => setConfirmingClear(false), CLEAR_CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [confirmingClear]);

  // Keys typed with nothing focused are this surface's only when it was the
  // last thing pressed: beside another board they belong to that board.
  const lastPressedRef = useRef(false);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      lastPressedRef.current =
        event.target instanceof Node && !!rootRef.current?.contains(event.target);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, []);

  // Keyboard shortcut routing
  useEffect(() => {
    if (readOnly) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Cmd+C / Cmd+V / Cmd+A belong to the browser, and another surface or
      // the page owns keys typed outside this one.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!isSurfaceKeyTarget(rootRef.current, e.target, lastPressedRef.current)) return;
      const k = e.key.toLowerCase();
      const shortcutTool = TOOL_KEY_SHORTCUTS[k];
      if (k === '/') {
        e.preventDefault();
        setQuickInsertOpen((open) => !open);
      } else if (shortcutTool) {
        setPrefsState((p) => ({ ...p, tool: shortcutTool }));
      } else if (k === '1' || k === '2' || k === '3')
        setPrefsState((p) => ({ ...p, size: (Number(k) - 1) as SizeIndex }));
      else if (e.key === 'Escape') setPrefsState((p) => ({ ...p, tool: 'select' }));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly]);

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
