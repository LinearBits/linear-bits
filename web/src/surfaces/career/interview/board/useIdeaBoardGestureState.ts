import { useRef, useState } from 'react';
import type { Point } from './ideaBoardGeometry';
import {
  NOTHING_ERASED,
  type ConnectionDraft,
  type Draft,
  type Gesture,
  type Marquee,
} from './ideaBoardSurfaceModel';

export type ScalePatch = { x: number; y: number; width?: number; height?: number };

export type PendingFrame = {
  hits: string[] | null;
  marquee: boolean;
  trail: Point[] | null;
  erasing: boolean;
  pan: { x: number; y: number } | null;
  connection: { gesture: Gesture; world: Point } | null;
};

export const EMPTY_PENDING: PendingFrame = {
  hits: null,
  marquee: false,
  trail: null,
  erasing: false,
  pan: null,
  connection: null,
};

export function computeScaledSelection(
  gesture: Gesture,
  dx: number,
  dy: number,
): Map<string, ScalePatch> {
  const { x: origX, y: origY, width: origW = 100, height: origH = 100, handle = 'se' } = gesture;
  let newX = handle.includes('w') ? origX + dx : origX;
  let newY = handle.includes('n') ? origY + dy : origY;
  let newW = handle.includes('e') ? origW + dx : handle.includes('w') ? origW - dx : origW;
  let newH = handle.includes('s') ? origH + dy : handle.includes('n') ? origH - dy : origH;
  if (newW < 80) {
    if (handle.includes('w')) newX -= 80 - newW;
    newW = 80;
  }
  if (newH < 60) {
    if (handle.includes('n')) newY -= 60 - newH;
    newH = 60;
  }
  const scaleX = origW > 0 ? newW / origW : 1;
  const scaleY = origH > 0 ? newH / origH : 1;
  const draftMap = new Map<string, ScalePatch>();
  for (const [id, init] of gesture.initialNotes?.entries() ?? []) {
    draftMap.set(id, {
      x: Math.round(newX + (init.x - origX) * scaleX),
      y: Math.round(newY + (init.y - origY) * scaleY),
      width: Math.max(init.minWidth, 80, Math.round(init.width * scaleX)),
      height: Math.max(init.minHeight, 50, Math.round(init.height * scaleY)),
    });
  }
  return draftMap;
}

/** What a gesture draws while it runs (state) and reads between frames (refs). */
export function useIdeaBoardGestureState() {
  const gestureRef = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const frameRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const suppressClickRef = useRef(false);
  const [groupDraft, setGroupDraft] = useState<{ dx: number; dy: number } | null>(null);
  const groupDraftRef = useRef<{ dx: number; dy: number } | null>(null);
  const [selectionScaleDraft, setSelectionScaleDraft] = useState<Map<string, ScalePatch> | null>(
    null,
  );
  const selectionScaleDraftRef = useRef<Map<string, ScalePatch> | null>(null);
  const [marquee, setMarqueeState] = useState<Marquee | null>(null);
  const marqueeRef = useRef<Marquee | null>(null);
  const [connection, setConnectionState] = useState<ConnectionDraft | null>(null);
  const connectionRef = useRef<ConnectionDraft | null>(null);
  const [intersecting, setIntersecting] = useState<string[]>([]);
  const [eraserTrail, setEraserTrail] = useState<Point[] | null>(null);
  const [erasing, setErasingState] = useState<{ notes: string[]; links: string[] }>(NOTHING_ERASED);
  const erasingRef = useRef(erasing);
  const setMarquee = (next: Marquee | null) => {
    marqueeRef.current = next;
    setMarqueeState(next);
  };
  const setConnection = (next: ConnectionDraft | null) => {
    connectionRef.current = next;
    setConnectionState(next);
  };
  const setErasing = (next: { notes: string[]; links: string[] }) => {
    erasingRef.current = next;
    setErasingState(next);
  };
  return {
    gestureRef,
    draft,
    setDraft,
    draftRef,
    frameRef,
    dragging,
    setDragging,
    suppressClickRef,
    groupDraft,
    setGroupDraft,
    groupDraftRef,
    selectionScaleDraft,
    setSelectionScaleDraft,
    selectionScaleDraftRef,
    marquee,
    marqueeRef,
    setMarquee,
    connection,
    connectionRef,
    setConnection,
    intersecting,
    setIntersecting,
    eraserTrail,
    setEraserTrail,
    erasing,
    erasingRef,
    setErasing,
  };
}

export type IdeaBoardGestureState = ReturnType<typeof useIdeaBoardGestureState>;
