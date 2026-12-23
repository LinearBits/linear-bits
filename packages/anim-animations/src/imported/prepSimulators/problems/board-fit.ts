import { useLayoutEffect, useRef } from 'react';

/** Below this the board's 10px captions stop being readable, so a taller board scrolls instead. */
export const MIN_BOARD_FIT = 0.7;
const MAX_PASSES = 4;

/** The next zoom for a board whose content is `content` px long in a `box` px slot, on either axis. */
export function nextBoardFit(fit: number, content: number, box: number): number {
  if (box <= 0 || content <= box + 1) return fit;
  // Floored to 1/100 so rounding never leaves the last pixel row outside the box.
  return Math.max(MIN_BOARD_FIT, Math.floor(((fit * box) / content) * 100) / 100);
}

/**
 * Zooms a self-sizing board down (`--board-fit`) until its rows fit the panel:
 * a short or narrow panel otherwise hid the last rows or cells past the edge of a scroll box.
 * The fit only shrinks while the panel keeps its size, so a board that gains
 * and loses a row does not pulse from step to step.
 */
export function useBoardFit<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const last = useRef({ w: 0, h: 0, fit: 1 });

  const measure = useRef(() => {
    const board = ref.current;
    // Step thumbnails clip instead of scrolling and set their own zoom in CSS.
    if (!board || getComputedStyle(board).overflowY !== 'auto') return;
    // The outer size: a scrollbar coming or going changes the inner one, not the panel.
    const w = board.offsetWidth;
    const h = board.offsetHeight;
    if (w === 0 || h === 0) return;
    if (last.current.w !== w || last.current.h !== h) {
      last.current = { w, h, fit: 1 };
      board.style.removeProperty('--board-fit');
    }
    // Zooming out also widens the lines, so text rewraps: settle over a few passes.
    for (let pass = 0; pass < MAX_PASSES; pass++) {
      const fit = Math.min(
        nextBoardFit(last.current.fit, board.scrollHeight, board.clientHeight),
        nextBoardFit(last.current.fit, board.scrollWidth, board.clientWidth),
      );
      if (fit === last.current.fit) return;
      last.current.fit = fit;
      board.style.setProperty('--board-fit', String(fit));
    }
  });

  // Every render is a new step, and a step can add a row.
  useLayoutEffect(() => measure.current());

  useLayoutEffect(() => {
    const board = ref.current;
    if (!board || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measure.current());
    observer.observe(board);
    return () => observer.disconnect();
  }, []);

  return ref;
}
