import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import type { CodePiece } from '../code/index';

const DRAG_THRESHOLD = 8;

function isOverAssembled(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'> | null,
): boolean {
  if (!rect) return false;
  return (
    clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
  );
}

function ghostTransform(x: number, y: number): string {
  return `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(1.03)`;
}

/** Mobile tray pointer drag — horizontal pick-up with vertical scroll passthrough. */
export function useTrayPointerDrag({
  variant,
  assembledRef,
  onPlace,
  setDragOver,
}: {
  variant: 'default' | 'mobile';
  assembledRef: RefObject<HTMLDivElement | null>;
  onPlace: (piece: CodePiece, index: number) => void;
  setDragOver: (over: boolean) => void;
}) {
  const [pointerGhost, setPointerGhost] = useState<{
    piece: CodePiece;
    width: number;
    initialX: number;
    initialY: number;
  } | null>(null);
  const ghostElRef = useRef<HTMLDivElement | null>(null);
  const ghostPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const ghostRafRef = useRef(0);
  const pointerDragRef = useRef<{
    piece: CodePiece;
    startX: number;
    startY: number;
    active: boolean;
    axis: 'x' | 'y' | null;
    pointerId: number;
    target: HTMLElement;
    captured: boolean;
    width: number;
    index: number;
    assembledRect: DOMRect | null;
  } | null>(null);
  const dragMovedRef = useRef(false);

  const cancelGhostFrame = useCallback(() => {
    if (ghostRafRef.current) {
      cancelAnimationFrame(ghostRafRef.current);
      ghostRafRef.current = 0;
    }
  }, []);

  useEffect(() => cancelGhostFrame, [cancelGhostFrame]);

  const scheduleGhostTransform = useCallback((x: number, y: number) => {
    ghostPosRef.current.x = x;
    ghostPosRef.current.y = y;
    if (ghostRafRef.current) return;
    ghostRafRef.current = requestAnimationFrame(() => {
      ghostRafRef.current = 0;
      const el = ghostElRef.current;
      if (el) el.style.transform = ghostTransform(ghostPosRef.current.x, ghostPosRef.current.y);
    });
  }, []);

  const clearPointerDrag = useCallback(() => {
    cancelGhostFrame();
    pointerDragRef.current = null;
    setPointerGhost(null);
  }, [cancelGhostFrame]);

  const onTrayPointerMove = useCallback(
    (e: PointerEvent) => {
      const drag = pointerDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (Math.hypot(dx, dy) >= 4) dragMovedRef.current = true;

      if (!drag.active) {
        if (Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return;
        if (Math.abs(dy) >= Math.abs(dx)) {
          pointerDragRef.current = null;
          return;
        }
        drag.axis = 'x';
        drag.active = true;
        dragMovedRef.current = true;
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          drag.captured = true;
        } catch {
          /* capture is best-effort */
        }
        ghostPosRef.current.x = e.clientX;
        ghostPosRef.current.y = e.clientY;
        setPointerGhost({
          piece: drag.piece,
          width: drag.width,
          initialX: e.clientX,
          initialY: e.clientY,
        });
      }

      e.preventDefault();
      e.stopPropagation();
      scheduleGhostTransform(e.clientX, e.clientY);
      setDragOver(isOverAssembled(e.clientX, e.clientY, drag.assembledRect));
    },
    [scheduleGhostTransform, setDragOver],
  );

  const finishTrayPointer = useCallback(
    (e: PointerEvent, piece: CodePiece, index: number) => {
      const drag = pointerDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;

      if (drag.active) {
        if (isOverAssembled(e.clientX, e.clientY, drag.assembledRect)) {
          onPlace(piece, index);
        }
      } else if (!dragMovedRef.current) {
        onPlace(piece, index);
      }

      try {
        if (drag.captured) (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* capture may already be released */
      }
      clearPointerDrag();
      setDragOver(false);
    },
    [onPlace, clearPointerDrag, setDragOver],
  );

  // A cancelled pointer (OS long-press callout, browser scroll takeover) is not
  // a release: it must never place the piece, or it charges a mistake the
  // learner did not make.
  const cancelTrayPointer = useCallback(
    (e: PointerEvent) => {
      const drag = pointerDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      try {
        if (drag.captured) (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {
        /* capture may already be released */
      }
      clearPointerDrag();
      setDragOver(false);
    },
    [clearPointerDrag, setDragOver],
  );

  const onTrayPointerDown = useCallback(
    (e: PointerEvent, piece: CodePiece, index: number) => {
      if (variant !== 'mobile' || e.button !== 0) return;
      const target = e.currentTarget as HTMLElement;
      pointerDragRef.current = {
        piece,
        startX: e.clientX,
        startY: e.clientY,
        active: false,
        axis: null,
        pointerId: e.pointerId,
        target,
        captured: false,
        width: target.getBoundingClientRect().width,
        index,
        assembledRect: assembledRef.current?.getBoundingClientRect() ?? null,
      };
      dragMovedRef.current = false;
    },
    [assembledRef, variant],
  );

  return {
    pointerGhost,
    ghostElRef,
    onTrayPointerDown,
    onTrayPointerMove,
    finishTrayPointer,
    cancelTrayPointer,
    isDraggingPiece: (pieceId: string) => pointerGhost?.piece.id === pieceId,
  };
}
