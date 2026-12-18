import {
  useRef,
  useState,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type SetStateAction,
} from 'react';
import {
  SKETCH_WIDTH,
  encodeStroke,
  resolveStrokeIndexes,
  strokeSelectHit,
  strokesHitAlong,
  strokesInBox,
  translateStroke,
  type SketchMode,
  type SketchPoint,
  type SketchStroke,
} from '../ideaSketchStrokes';
import { safeReleasePointerCapture, safeSetPointerCapture } from '../safePointerCapture';
import {
  SYSTEM_TEXT_NOTE_ID_PREFIX,
  createSystemElement,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import { EMPTY_SET } from './WhiteboardChrome';
import { ERASER_RADIUS, MIN_STEP, SKETCH_SIZES, pointFrom, type PenPrefs } from './whiteboardPrefs';
import { buildToolStrokePoints } from './whiteboardSystemActions';
import type { NativeGesture as Gesture } from './nativeWhiteboardModel';

export function useNativeWhiteboardDrawing({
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
}: {
  readOnly: boolean;
  viewHeight: number;
  prefs: PenPrefs;
  sysElements: SystemDesignElement[];
  rawStrokes: string[];
  strokes: readonly (SketchStroke | null)[];
  setPrefsState: Dispatch<SetStateAction<PenPrefs>>;
  setSysElements: Dispatch<SetStateAction<SystemDesignElement[]>>;
  setRawStrokes: Dispatch<SetStateAction<string[]>>;
  setSelectedElementId: Dispatch<SetStateAction<string | null>>;
  setSelectedStrokeIdx: Dispatch<SetStateAction<number | null>>;
  setEditingId: Dispatch<SetStateAction<string | null>>;
  setEditingLabel: Dispatch<SetStateAction<string>>;
  setLiveStrokeOverride: Dispatch<SetStateAction<{ index: number; stroke: SketchStroke } | null>>;
  onPointerUpdate?:
    | ((payload: {
        readonly pointer: { readonly x: number; readonly y: number };
        readonly button: 'up' | 'down';
      }) => void)
    | undefined;
  emitChange: (
    nextStrokes: string[],
    nextElements: SystemDesignElement[],
    record?: boolean | string,
  ) => void;
}) {
  const [selectBox, setSelectBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [live, setLive] = useState<SketchStroke | null>(null);
  const [erasing, setErasing] = useState<ReadonlySet<number>>(EMPTY_SET);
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

  return {
    selectBox,
    live,
    erasing,
    onPointerDown,
    onPointerMove,
    onPointerUp: (e: ReactPointerEvent<SVGSVGElement>) => finish(e, false),
    onPointerCancel: (e: ReactPointerEvent<SVGSVGElement>) => finish(e, true),
  };
}
