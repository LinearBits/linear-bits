import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import { IDEA_STROKE_LIMIT } from '../ideaBoardDocument';
import type { IdeaNodeBodyProps } from '../ideaNodeTypes';
import {
  SKETCH_WIDTH,
  computeStrokeSignature,
  encodeStroke,
  resolveStrokeIndexes,
  scaleStrokeToBox,
  simplifyPoints,
  strokeSelectHit,
  strokesHitAlong,
  strokesInBox,
  translateStroke,
  type SketchBox,
  type SketchMode,
  type SketchPoint,
  type SketchStroke,
} from '../ideaSketchStrokes';
import { safeReleasePointerCapture, safeSetPointerCapture } from '../safePointerCapture';
import type { ResizeHandle, SystemDesignElement } from '../ideaSystemPrimitives';
import { EMPTY_SET } from './WhiteboardChrome';
import {
  ERASER_RADIUS,
  MIN_STEP,
  SKETCH_SIZES,
  combinedStrokesBounds,
  computeStrokeResizeBounds,
  pointFrom,
  rememberStroke,
  type Gesture,
  type PenPrefs,
  type SizeIndex,
} from './whiteboardPrefs';
import { buildToolStrokePoints } from './whiteboardSystemActions';

export function useIdeaWhiteboardDrawing({
  noteId,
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
}: {
  noteId: string;
  board: IdeaNodeBodyProps['board'];
  env: IdeaNodeBodyProps['env'];
  viewHeight: number;
  canvasWrapRef: RefObject<HTMLDivElement | null>;
  prefs: PenPrefs;
  strokes: readonly (SketchStroke | null)[];
  activeStrokeStrings: readonly string[];
  sysElements: readonly SystemDesignElement[];
  selectedElementId: string | null;
  selectedElementIds: ReadonlySet<string>;
  selectedStrokeIndices: ReadonlySet<number>;
  commitSysElements: (next: readonly SystemDesignElement[]) => void;
  commitNextStrokes: (nextEncoded: string[]) => void;
  setSelectedElementId: Dispatch<SetStateAction<string | null>>;
  setSelectedElementIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setSelectedStrokeIndices: Dispatch<SetStateAction<ReadonlySet<number>>>;
  setPendingTextTool: Dispatch<SetStateAction<{ x: number; y: number; value: string } | null>>;
}) {
  const runtime = useAppRuntime();
  const gesture = useRef<Gesture | null>(null);
  const [live, setLive] = useState<SketchStroke | null>(null);
  const [erasing, setErasing] = useState<ReadonlySet<number>>(EMPTY_SET);
  const [liveStrokeDelta, setLiveStrokeDelta] = useState<{ dx: number; dy: number } | null>(null);
  const [liveStrokeScale, setLiveStrokeScale] = useState<{
    fromBox: SketchBox;
    toBox: SketchBox;
  } | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<SketchBox | null>(null);

  const resetTransient = useCallback(() => {
    gesture.current = null;
    setLive(null);
    setErasing(EMPTY_SET);
    setSelectedStrokeIndices(EMPTY_SET);
    setMarqueeBox(null);
  }, [setSelectedStrokeIndices]);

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
    setSelectedElementId,
    setSelectedElementIds,
    setSelectedStrokeIndices,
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
    setSelectedElementId,
    setSelectedElementIds,
    setSelectedStrokeIndices,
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
        (board as any).removeStrokesBySignatures(noteId, signatures);
      } else {
        board.removeStrokes(noteId, resolved);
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
    if (board.addStroke(noteId, encoded)) {
      rememberStroke(noteId, encoded, runtime);
    } else {
      env.notify(
        activeStrokeStrings.length >= IDEA_STROKE_LIMIT
          ? `This sketch is full (${IDEA_STROKE_LIMIT} strokes) — erase some or start a new sketch`
          : 'That stroke could not be saved',
      );
    }
  };

  return {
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
  };
}
