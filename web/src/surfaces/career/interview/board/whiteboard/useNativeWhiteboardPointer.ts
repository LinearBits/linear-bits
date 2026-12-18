import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  SKETCH_WIDTH,
  buildArrowPoints,
  encodeStroke,
  resolveStrokeIndexes,
  scaleStrokeToBox,
  singleStrokeBounds,
  type SketchPoint,
  type SketchStroke,
} from '../ideaSketchStrokes';
import { safeSetPointerCapture } from '../safePointerCapture';
import type { ConnectionPort, ResizeHandle, SystemDesignElement } from '../ideaSystemPrimitives';
import {
  SKETCH_SIZES,
  computeElementDragSnap,
  computeElementResizeBox,
  computeStrokeResizeBounds,
  portCoordinates,
  type PenPrefs,
} from './whiteboardPrefs';

export function useNativeWhiteboardPointer({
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
}: {
  readOnly: boolean;
  drawing: boolean;
  viewHeight: number;
  canvasWrapRef: RefObject<HTMLDivElement | null>;
  sysElements: SystemDesignElement[];
  rawStrokes: string[];
  strokes: readonly (SketchStroke | null)[];
  selectedStrokeIdx: number | null;
  prefs: PenPrefs;
  setSysElements: Dispatch<SetStateAction<SystemDesignElement[]>>;
  setRawStrokes: Dispatch<SetStateAction<string[]>>;
  setSelectedStrokeIdx: Dispatch<SetStateAction<number | null>>;
  setLiveStrokeOverride: Dispatch<SetStateAction<{ index: number; stroke: SketchStroke } | null>>;
  emitChange: (
    nextStrokes: string[],
    nextElements: SystemDesignElement[],
    record?: boolean | string,
  ) => void;
}) {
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
    [readOnly, drawing, setSelectedStrokeIdx],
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
    [canvasWrapRef, setLiveStrokeOverride, sysElements, viewHeight],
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
    [
      sysElements,
      rawStrokes,
      prefs.pen,
      setRawStrokes,
      setLiveStrokeOverride,
      setSysElements,
      emitChange,
    ],
  );

  // A cancelled touch drag or resize reverts instead of committing.
  const handleCanvasWrapPointerCancel = useCallback(
    (e: React.PointerEvent) => {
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
    },
    [setLiveStrokeOverride],
  );

  return {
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
  };
}
