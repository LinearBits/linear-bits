import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';

export const DECK_WINDOW = 3;
const DRAG_COMMIT_PX = 72;
const DRAG_START_PX = 16;
const FLICK_PX_MS = 0.42;
const FLICK_MIN_PX = 22;
const END_RESIST = 0.3;
const WHEEL_LOCK_MS = 380;

export function clampDeckIndex(index: number, length: number) {
  if (length <= 0) return 0;
  return Math.min(Math.max(index, 0), length - 1);
}

export function deckOffset(index: number, activeIndex: number, length: number) {
  return clampDeckIndex(index, length) - clampDeckIndex(activeIndex, length);
}

export function resistedDrag(dx: number, canPrev: boolean, canNext: boolean) {
  if (dx > 0 && !canPrev) return dx * END_RESIST;
  if (dx < 0 && !canNext) return dx * END_RESIST;
  return dx;
}

/** LTR: drag left (negative x) advances. RTL: drag right advances. */
export function deckStepFromDrag(dx: number, vx: number, direction: 1 | -1): -1 | 0 | 1 {
  const flicked = Math.abs(vx) >= FLICK_PX_MS && Math.abs(dx) >= FLICK_MIN_PX;
  if (Math.abs(dx) < DRAG_COMMIT_PX && !flicked) return 0;
  return dx * direction < 0 ? 1 : -1;
}

export function deckVelocity(samples: readonly { x: number; t: number }[]) {
  const last = samples[samples.length - 1];
  const prev = samples[samples.length - 2];
  if (!last || !prev) return 0;
  const dt = last.t - prev.t;
  return dt <= 0 ? 0 : (last.x - prev.x) / dt;
}

function isDeckChrome(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('.mas-deck__nav, .mas-deck__rail'));
}

/**
 * Rest pose plus the hand that's currently pulling the front plate.
 * Incoming neighbours rise to meet it so the stack feels physical.
 */
export type DeckCardPose = CSSProperties & {
  '--deck-x': number;
  '--deck-y': number;
  '--deck-z': number;
  '--deck-rot': number;
  '--deck-tilt': number;
  '--deck-scale': number;
  '--deck-opacity': number;
  '--deck-layer': number;
};

export function deckCardPose(offset: number, direction: 1 | -1, dragX = 0): DeckCardPose {
  const progress = Math.max(-1.25, Math.min(1.25, dragX / 150));
  const incoming =
    (progress > 0 && offset === -1) || (progress < 0 && offset === 1) ? Math.abs(progress) : 0;
  const outgoing = offset === 0 ? Math.abs(progress) : 0;
  const abs = Math.min(Math.abs(offset), DECK_WINDOW + 1);
  const sign = offset === 0 ? 0 : offset > 0 ? 1 : -1;
  const hidden = Math.abs(offset) > DECK_WINDOW;
  const front = offset === 0;
  const poseX = sign * (18 + abs * 24) * direction;
  const poseY = abs * 16;
  const poseZ = -abs * 40;
  const poseRot = sign * abs * 6.8 * direction;
  const poseScale = hidden ? 0.74 : 1 - abs * 0.062;
  const x = poseX * (1 - incoming) + (front ? dragX : 0);
  const y = poseY * (1 - incoming) - outgoing * 8;
  const rot = poseRot * (1 - incoming) + (front ? progress * 10 : incoming * -progress * 5);
  return {
    '--deck-x': x,
    '--deck-y': y,
    '--deck-z': poseZ * (1 - incoming),
    '--deck-rot': rot,
    '--deck-tilt': front ? progress * -18 : incoming * progress * 12,
    '--deck-scale': hidden ? 0.74 : poseScale * (1 - incoming) + incoming * 0.985,
    '--deck-opacity': hidden ? 0 : Math.min(1, 1 - abs * 0.08 + incoming * 0.1),
    '--deck-layer': hidden ? 0 : front ? 14 : 10 - abs,
    // Peeking plates share the same box. If they stay clickable, a tap on the
    // stack hits a buried card and only walks the deck — never the picker.
    pointerEvents: hidden || !front ? 'none' : undefined,
  };
}

/**
 * Walk a deck of cards: arrows, rail dots, live drag with spring-back,
 * and a tap on the front plate that still opens the picture picker.
 */
export function usePegCardDeck(length: number, initialIndex = 0) {
  const [index, setIndex] = useState(() => clampDeckIndex(initialIndex, length));
  const [drag, setDrag] = useState({ x: 0, active: false });
  const safeIndex = clampDeckIndex(index, length);
  if (safeIndex !== index) setIndex(safeIndex);

  const start = useRef<{ x: number; y: number } | null>(null);
  const samples = useRef<{ x: number; t: number }[]>([]);
  const pressedCard = useRef<HTMLElement | null>(null);
  const captured = useRef(false);
  const consumed = useRef(false);
  const wheelLock = useRef(0);
  const indexRef = useRef(safeIndex);
  indexRef.current = safeIndex;
  // Pointer events can arrive at 120 Hz+, and each drag update re-renders the
  // whole deck, so moves are coalesced to one state update per frame.
  const dragFrame = useRef(0);
  const pendingDragX = useRef(0);
  const cancelDragFrame = useCallback(() => {
    if (dragFrame.current) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = 0;
  }, []);
  useEffect(() => cancelDragFrame, [cancelDragFrame]);

  const move = useCallback(
    (delta: number) => {
      if (!length) return;
      setIndex((current) => clampDeckIndex(current + delta, length));
    },
    [length],
  );

  const goTo = useCallback(
    (next: number) => {
      setIndex(clampDeckIndex(next, length));
    },
    [length],
  );

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || isDeckChrome(event.target)) return;
    // Do not capture yet: capturing on the deck retargets the following
    // click away from the card, so a tap would never open the picker.
    start.current = { x: event.clientX, y: event.clientY };
    samples.current = [{ x: event.clientX, t: event.timeStamp }];
    pressedCard.current =
      event.target instanceof Element ? event.target.closest('.mas-card') : null;
    captured.current = false;
    consumed.current = false;
  }, []);

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const origin = start.current;
      if (!origin) return;
      samples.current = [...samples.current.slice(-4), { x: event.clientX, t: event.timeStamp }];
      const raw = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      if (Math.abs(raw) < DRAG_START_PX || Math.abs(raw) <= Math.abs(dy)) return;
      if (!captured.current && event.pointerId != null) {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        captured.current = true;
      }
      const at = indexRef.current;
      pendingDragX.current = resistedDrag(raw, at > 0, at < length - 1);
      if (dragFrame.current) return;
      dragFrame.current = requestAnimationFrame(() => {
        dragFrame.current = 0;
        setDrag({ x: pendingDragX.current, active: true });
      });
    },
    [length],
  );

  const finishPointer = useCallback(
    (event: ReactPointerEvent<HTMLElement>, direction: 1 | -1, cancelled: boolean) => {
      const origin = start.current;
      const card = pressedCard.current;
      cancelDragFrame();
      start.current = null;
      pressedCard.current = null;
      captured.current = false;
      if (event.pointerId != null) event.currentTarget.releasePointerCapture?.(event.pointerId);
      if (!origin) {
        setDrag({ x: 0, active: false });
        return;
      }
      const at = indexRef.current;
      const dx = resistedDrag(event.clientX - origin.x, at > 0, at < length - 1);
      const step = cancelled ? 0 : deckStepFromDrag(dx, deckVelocity(samples.current), direction);
      samples.current = [];
      setDrag({ x: 0, active: false });
      if (step) {
        consumed.current = true;
        move(step);
        return;
      }
      // Capture (or a 3D hit on a buried plate) can drop the native click.
      // Activate the pressed card ourselves so a tap still opens the picker.
      if (!cancelled && card) {
        consumed.current = false;
        card.click();
        consumed.current = true;
        return;
      }
      consumed.current = cancelled;
    },
    [cancelDragFrame, length, move],
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>, direction: 1 | -1) => {
      finishPointer(event, direction, false);
    },
    [finishPointer],
  );
  const onPointerCancel = useCallback(
    (event: ReactPointerEvent<HTMLElement>, direction: 1 | -1) => {
      finishPointer(event, direction, true);
    },
    [finishPointer],
  );

  const onWheel = useCallback(
    (event: ReactWheelEvent<HTMLElement>, direction: 1 | -1) => {
      if (Math.abs(event.deltaX) < 24 || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      const now = event.timeStamp;
      if (now < wheelLock.current) return;
      wheelLock.current = now + WHEEL_LOCK_MS;
      move((event.deltaX > 0 ? 1 : -1) * direction);
    },
    [move],
  );

  const takeClick = useCallback(() => {
    if (!consumed.current) return false;
    consumed.current = false;
    return true;
  }, []);

  return {
    index: safeIndex,
    drag,
    setIndex: goTo,
    move,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onWheel,
    takeClick,
  };
}
