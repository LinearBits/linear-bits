import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useCanvasActionsOptional } from '@/surfaces/collaboration/canvas';
import {
  shouldRestoreMaximizedOnOutside,
  STUDIO_WORKSPACE_PANEL_ID,
} from '../../canvas/studioMaximizeOutside';
import {
  RAIL_WIDTH_MAX,
  RAIL_WIDTH_MIN,
  type TypeAlongPrefs,
} from '@/store/typealong/typeAlongStats';
import {
  now,
  patchPrefs,
  resetStatsForSession,
  restartSession,
  setPeek as setSessionPeek,
} from '@/store/typealong/typeAlongSession';
import type { useTypeAlongSound } from '@/lib/typealong/useTypeAlongSound';
import { useTypeAlongKeyDispatch, useTypeAlongTextDispatch } from './useTypeAlongKeyDispatch';

/**
 * Keyboard input, rail resize, and studio-maximize wiring for a
 * TypeAlongPane that already owns its session (`useOwnedTypeAlongSession`).
 */
export function useTypeAlongPaneSession({
  sessionId,
  enableStudioMaximize,
  onNext,
  prefs,
  sound,
  surfaceRef,
}: {
  sessionId: string;
  enableStudioMaximize: boolean;
  onNext?: (() => void) | undefined;
  prefs: TypeAlongPrefs;
  sound: ReturnType<typeof useTypeAlongSound>;
  surfaceRef: RefObject<HTMLDivElement | null>;
}) {
  const canvasActions = useCanvasActionsOptional();
  const [announce, setAnnounce] = useState('');
  const [railWidth, setRailWidth] = useState(prefs.railWidth);
  const railDragRef = useRef<{ startX: number; startW: number; width?: number } | null>(null);
  const maximizedByTypeAlongRef = useRef(false);

  useEffect(() => setRailWidth(prefs.railWidth), [prefs.railWidth]);

  useEffect(() => {
    if (!enableStudioMaximize) return;
    const restore = canvasActions?.restoreMaximizedPanel;
    const onPointerDown = (event: PointerEvent) => {
      if (!restore || !maximizedByTypeAlongRef.current) return;
      if (event.target instanceof Element && event.target.closest('.tal-rail')) return;
      if (!shouldRestoreMaximizedOnOutside(event.target, STUDIO_WORKSPACE_PANEL_ID)) return;
      maximizedByTypeAlongRef.current = false;
      restore();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      if (maximizedByTypeAlongRef.current) {
        maximizedByTypeAlongRef.current = false;
        restore?.();
      }
    };
  }, [canvasActions?.restoreMaximizedPanel, enableStudioMaximize]);

  const onStudioMaximizePointerDown = useCallback(() => {
    if (!enableStudioMaximize) return;
    maximizedByTypeAlongRef.current = true;
    canvasActions?.maximizePanel?.(STUDIO_WORKSPACE_PANEL_ID);
  }, [canvasActions, enableStudioMaximize]);

  const persistPrefs = useCallback((patch: Partial<TypeAlongPrefs>) => {
    patchPrefs(patch);
  }, []);

  const setPeek = useCallback((next: boolean) => setSessionPeek(sessionId, next), [sessionId]);

  const onRailResizeDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      railDragRef.current = { startX: e.clientX, startW: railWidth };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [railWidth],
  );

  const onRailResizeMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = railDragRef.current;
    if (!drag) return;
    const next = Math.min(
      RAIL_WIDTH_MAX,
      Math.max(RAIL_WIDTH_MIN, Math.round(drag.startW + (drag.startX - e.clientX))),
    );
    drag.width = next;
    // The width is only a CSS variable on the rail, so paint it onto the element;
    // a setState per pointermove would re-render the whole pane at pointer rate.
    e.currentTarget.parentElement?.style.setProperty('--tal-rail-w', `${next}px`);
  }, []);

  const onRailResizeUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = railDragRef.current;
    if (!drag) return;
    railDragRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const width = drag.width ?? drag.startW;
    setRailWidth(width);
    patchPrefs({ railWidth: width });
  }, []);

  const restart = useCallback(() => {
    restartSession(sessionId);
    surfaceRef.current?.focus({ preventScroll: true });
  }, [sessionId, surfaceRef]);

  const handleResetStats = useCallback(() => {
    resetStatsForSession(sessionId);
  }, [sessionId]);

  const keyOptions = { sessionId, prefs, sound, onNext, announce: setAnnounce };
  const handleKeyDown = useTypeAlongKeyDispatch(keyOptions);
  const handleText = useTypeAlongTextDispatch(keyOptions);

  return {
    announce,
    railWidth,
    onRailResizeDown,
    onRailResizeMove,
    onRailResizeUp,
    onStudioMaximizePointerDown,
    persistPrefs,
    setPeek,
    restart,
    handleResetStats,
    handleKeyDown,
    handleText,
    now,
  };
}
