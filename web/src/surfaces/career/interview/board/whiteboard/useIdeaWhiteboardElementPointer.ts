import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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
  type SketchPoint,
  type SketchStroke,
} from '../ideaSketchStrokes';
import { safeSetPointerCapture } from '../safePointerCapture';
import type { IdeaNodeBodyProps } from '../ideaNodeTypes';
import type { ConnectionPort, ResizeHandle, SystemDesignElement } from '../ideaSystemPrimitives';
import { EMPTY_SET } from './WhiteboardChrome';
import {
  SKETCH_SIZES,
  computeElementDragSnap,
  computeElementResizeBox,
  pointFrom,
  portCoordinates,
  rememberStroke,
  type PenPrefs,
} from './whiteboardPrefs';

export function useIdeaWhiteboardElementPointer({
  noteId,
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
}: {
  noteId: string;
  board: IdeaNodeBodyProps['board'];
  viewHeight: number;
  canvasWrapRef: RefObject<HTMLDivElement | null>;
  sysElements: readonly SystemDesignElement[];
  elementsInteractive: boolean;
  chaosModeActive: boolean;
  selectedElementId: string | null;
  prefs: PenPrefs;
  commitSysElements: (next: readonly SystemDesignElement[]) => void;
  setLive: Dispatch<SetStateAction<SketchStroke | null>>;
  setChaosFaultIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setSelectedElementIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setSelectedStrokeIndices: Dispatch<SetStateAction<ReadonlySet<number>>>;
}) {
  const [liveMoving, setLiveMoving] = useState<{ id: string; x: number; y: number } | null>(null);
  const [liveResizing, setLiveResizing] = useState<{
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number } | null>(null);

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

  const runtime = useAppRuntime();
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
    [
      chaosModeActive,
      elementsInteractive,
      selectedElementId,
      setChaosFaultIds,
      setSelectedElementIds,
      setSelectedStrokeIndices,
    ],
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
    [elementsInteractive, prefs.pen, prefs.size, setLive],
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
    [canvasWrapRef, prefs.pen, prefs.size, setLive, sysElements, viewHeight],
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
            if (board.addStroke(noteId, encoded)) {
              rememberStroke(noteId, encoded, runtime);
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
    [board, commitSysElements, noteId, prefs.pen, prefs.size, runtime, setLive, sysElements],
  );

  return {
    liveMoving,
    liveResizing,
    snapGuides,
    handleElementPointerDown,
    handleResizePointerDown,
    handleConnectPointerDown,
    handleCanvasWrapPointerMove,
    handleCanvasWrapPointerUp,
  };
}
