import {
  useEffect,
  useRef,
  type Dispatch,
  type PointerEvent,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  createAnimationFrameScheduler,
  type AnimationFrameScheduler,
} from '@/lib/performance/animationFrameScheduler';
import {
  dragShapeTo,
  pushHistory,
  sceneDraft,
  scenePointFromClient,
  shapeLabel,
  type CanvasRect,
  type DragState,
} from './memorySceneCardCreatorModel';
import type { MemorySceneShape, StudioMemorySceneDraft } from './studioMemorySceneState';

type SceneSetter = Dispatch<SetStateAction<StudioMemorySceneDraft>>;
type HistorySetter = Dispatch<SetStateAction<StudioMemorySceneDraft[]>>;

/** Pointer dragging of scene pieces, with one undo entry per completed move. */
export function useMemorySceneCardCreatorDrag({
  scene,
  sceneRef,
  lastCommitKey,
  setScene,
  setHistory,
  setFuture,
  setSelectedId,
  setStatus,
}: {
  scene: StudioMemorySceneDraft;
  sceneRef: MutableRefObject<StudioMemorySceneDraft>;
  /** The editor's coalesce key; a completed move ends any typing run. */
  lastCommitKey: MutableRefObject<string | null>;
  setScene: SceneSetter;
  setHistory: HistorySetter;
  setFuture: HistorySetter;
  setSelectedId: (id: string | null) => void;
  setStatus: (status: string) => void;
}) {
  const canvasRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const captureElementRef = useRef<Element | null>(null);

  // Every scene write re-renders this whole editor, and pointermove fires at input
  // rate (120/s on high-refresh pointers), so a drag moves the piece at most once
  // per frame. Created here, not during render, so StrictMode's simulated unmount
  // cannot leave a cancelled scheduler behind.
  const dragFrameRef = useRef<AnimationFrameScheduler | null>(null);
  useEffect(() => {
    const frame = createAnimationFrameScheduler(() => {
      const drag = dragRef.current;
      if (!drag?.pending || !drag.point) return;
      drag.pending = false;
      const point = drag.point;
      setScene((current) => dragShapeTo(current, drag, point));
    });
    dragFrameRef.current = frame;
    return () => {
      frame.cancel();
      dragFrameRef.current = null;
    };
  }, [setScene]);

  const pointFromEvent = (event: PointerEvent<SVGElement>, rect?: CanvasRect) =>
    scenePointFromClient(
      event.clientX,
      event.clientY,
      rect ?? canvasRef.current?.getBoundingClientRect(),
    );

  const startDrag = (event: PointerEvent<SVGGElement>, shape: MemorySceneShape) => {
    event.preventDefault();
    event.stopPropagation();
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const point = pointFromEvent(event, canvasRect);
    if (!point) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    captureElementRef.current = event.currentTarget;
    dragRef.current = {
      id: shape.id,
      offsetX: point.x - shape.x,
      offsetY: point.y - shape.y,
      canvasRect: {
        left: canvasRect!.left,
        top: canvasRect!.top,
        width: canvasRect!.width,
        height: canvasRect!.height,
      },
      before: sceneDraft(scene),
      point: null,
      pending: false,
    };
    setSelectedId(shape.id);
    setStatus(`${shapeLabel(shape.kind)} selected. Drag or use arrow keys to move it.`);
  };

  const moveDrag = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = pointFromEvent(event, drag.canvasRect);
    if (!point) return;
    drag.point = point;
    drag.pending = true;
    dragFrameRef.current?.schedule();
  };

  const endDrag = (event?: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    // Cleared first, so a frame still queued for this drag finds nothing to apply.
    dragRef.current = null;
    const { point } = drag;
    if (point && drag.pending) setScene((current) => dragShapeTo(current, drag, point));
    const target = captureElementRef.current ?? (event?.target as Element | undefined) ?? null;
    captureElementRef.current = null;
    if (
      target &&
      typeof target.releasePointerCapture === 'function' &&
      event &&
      typeof target.hasPointerCapture === 'function' &&
      target.hasPointerCapture(event.pointerId)
    ) {
      target.releasePointerCapture(event.pointerId);
    }
    // Compare against sceneRef — endDrag closes over a stale `scene` from the render
    // that started the drag, so a successful move would look unchanged and skip undo.
    // The newest position is applied on top: the write just queued, or one from a
    // frame that has not rendered yet, is not in sceneRef.
    const settled = point ? dragShapeTo(sceneRef.current, drag, point) : sceneRef.current;
    if (JSON.stringify(drag.before) !== JSON.stringify(settled)) {
      setHistory((current) => pushHistory(current, drag.before));
      lastCommitKey.current = null;
      setFuture([]);
      setStatus('Piece moved.');
    }
  };

  return { canvasRef, startDrag, moveDrag, endDrag };
}
