/**
 * Choosing where a type-along run starts, on the typing surface itself.
 *
 * - The gutter's line numbers start a run from that line in one click.
 * - ⌘/Ctrl+G opens the line picker: ↑/↓, PgUp/PgDn and Home/End move it,
 *   Shift extends it into a span, digits jump to a line number, Enter starts,
 *   Esc cancels. With the pointer, click a line to start there, or drag (or
 *   Shift+click) across lines to drill just that span.
 *
 * Stepped runs type rebuilt sections whose lines are not the reference's, so
 * there ⌘/Ctrl+G opens the practice panel, whose line strip starts runs instead.
 */
import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import {
  beginPick,
  cancelPick,
  commitPick,
  getSession,
  linesTracked,
  movePick,
  setPracticeOpen,
  startSessionAtLine,
  useTypeAlongSessionSelector,
} from '@/store/typealong/typeAlongSession';

/** How long typed digits keep adding to one line number. */
const DIGIT_WINDOW_MS = 900;

function lineOf(target: EventTarget | null): number | null {
  const el = target instanceof Element ? target.closest<HTMLElement>('[data-line]') : null;
  const line = el ? Number(el.dataset.line) : NaN;
  return Number.isInteger(line) ? line : null;
}

/** The next line holding code from `from` in direction `dir`, or `from` when none. */
function stepTypeable(typeable: readonly boolean[], from: number, delta: number): number {
  const dir = delta < 0 ? -1 : 1;
  let target = Math.min(Math.max(0, from + delta), typeable.length - 1);
  while (target >= 0 && target < typeable.length && !typeable[target]) target += dir;
  if (target >= 0 && target < typeable.length) return target;
  // Ran off the end: settle on the last code line in that direction.
  for (let i = from + dir; i >= 0 && i < typeable.length; i += dir) if (typeable[i]) target = i;
  return target >= 0 && target < typeable.length ? target : from;
}

export function useTypeAlongLinePicker(
  sessionId: string,
  surfaceRef: RefObject<HTMLElement | null>,
  focus: () => void,
): {
  /** Run before the typing dispatch; true when the key was the picker's. */
  onKeyDown: (e: ReactKeyboardEvent<HTMLElement>) => boolean;
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void;
  onClickCapture: (e: ReactMouseEvent<HTMLElement>) => void;
} {
  const dragRef = useRef(false);
  const committedRef = useRef(false);
  const digitsRef = useRef({ value: '', at: 0 });
  const head = useTypeAlongSessionSelector(sessionId, (s) => s?.pick?.head ?? null);

  // Keep the picker's line on screen as it moves.
  useEffect(() => {
    if (head == null) return;
    surfaceRef.current
      ?.querySelector(`[data-line="${head}"]`)
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [head, surfaceRef]);

  // A drag released outside the surface ends without starting anything.
  useEffect(() => {
    const end = () => {
      dragRef.current = false;
    };
    window.addEventListener('pointerup', end);
    return () => window.removeEventListener('pointerup', end);
  }, []);

  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>): boolean => {
      const s = getSession(sessionId);
      if (!s) return false;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (s.pick) cancelPick(sessionId);
        else if (linesTracked(s)) beginPick(sessionId);
        else setPracticeOpen(sessionId, true);
        return true;
      }
      const pick = s.pick;
      if (!pick) return false;
      // Every key belongs to the picker while it is open — none may type.
      const typeable = s.lineTypeable;
      const move = (line: number) => movePick(sessionId, line, e.shiftKey);
      switch (e.key) {
        case 'ArrowDown':
          move(stepTypeable(typeable, pick.head, 1));
          break;
        case 'ArrowUp':
          move(stepTypeable(typeable, pick.head, -1));
          break;
        case 'PageDown':
          move(stepTypeable(typeable, pick.head, 10));
          break;
        case 'PageUp':
          move(stepTypeable(typeable, pick.head, -10));
          break;
        case 'Home':
          move(Math.max(0, typeable.indexOf(true)));
          break;
        case 'End':
          move(Math.max(0, typeable.lastIndexOf(true)));
          break;
        case 'Enter':
          commitPick(sessionId);
          break;
        case 'Escape':
          // Ours, not an enclosing dialog's.
          e.stopPropagation();
          cancelPick(sessionId);
          break;
        default:
          if (/^[0-9]$/.test(e.key) && !mod) {
            const t = Date.now();
            const digits = digitsRef.current;
            const value = t - digits.at > DIGIT_WINDOW_MS ? e.key : digits.value + e.key;
            digitsRef.current = { value, at: t };
            const line = Number(value) - 1;
            if (line >= 0) movePick(sessionId, line, false);
          } else if (mod || e.altKey) {
            return false;
          }
      }
      e.preventDefault();
      return true;
    },
    [sessionId],
  );

  const onPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 || !getSession(sessionId)?.pick) return;
      const line = lineOf(e.target);
      if (line == null) return;
      // No text selection while sweeping out a span.
      e.preventDefault();
      dragRef.current = true;
      movePick(sessionId, line, e.shiftKey);
      focus();
    },
    [sessionId, focus],
  );

  const onPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!dragRef.current || (e.buttons & 1) === 0) return;
      const line = lineOf(e.target);
      if (line != null) movePick(sessionId, line, true);
    },
    [sessionId],
  );

  const onPointerUp = useCallback(() => {
    if (!dragRef.current) return;
    dragRef.current = false;
    committedRef.current = true;
    commitPick(sessionId);
  }, [sessionId]);

  const onClickCapture = useCallback(
    (e: ReactMouseEvent<HTMLElement>) => {
      // The pick already started a run; this click is its tail.
      if (committedRef.current) {
        committedRef.current = false;
        e.stopPropagation();
        focus();
        return;
      }
      const start =
        e.target instanceof Element ? e.target.closest<HTMLElement>('[data-start-line]') : null;
      if (!start) return;
      e.stopPropagation();
      startSessionAtLine(sessionId, Number(start.dataset.startLine));
      focus();
    },
    [sessionId, focus],
  );

  return { onKeyDown, onPointerDown, onPointerMove, onPointerUp, onClickCapture };
}
