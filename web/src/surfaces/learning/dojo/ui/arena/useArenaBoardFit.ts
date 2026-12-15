import { useLayoutEffect, type RefObject } from 'react';

/** Smallest and largest scale a board is fitted at. */
export const ARENA_FIT_MIN = 0.85;
export const ARENA_FIT_MAX = 1.8;

/**
 * How a board grows. Boards sized with dojoBoardSizing carry
 * `--dojo-cell-scale` in their cells' inline styles and grow through it; every
 * other board is drawn in fixed sizes and grows through `zoom`, which would
 * scale container-unit cells twice. A board that positions things from its own
 * DOM measurements opts out with `data-dojo-fit="none"`.
 */
export type ArenaFitMode = 'cells' | 'zoom' | 'none';

export function arenaFitMode(surface: Element): ArenaFitMode {
  if (surface.querySelector('[data-dojo-fit="none"]')) return 'none';
  return surface.querySelector('[style*="--dojo-cell-scale"]') ? 'cells' : 'zoom';
}

/**
 * The box a board actually draws in: the union of its leaf boxes (an SVG
 * counts as one leaf), so a full-width wrapper around a short row measures as
 * the row.
 */
function drawnExtent(surface: Element): { width: number; height: number } | null {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const element of surface.querySelectorAll('*')) {
    const svg = element.tagName.toLowerCase() === 'svg';
    if (!svg && (element.childElementCount > 0 || element.closest('svg'))) continue;
    const box = element.getBoundingClientRect();
    if (box.width < 1 || box.height < 1) continue;
    left = Math.min(left, box.left);
    top = Math.min(top, box.top);
    right = Math.max(right, box.right);
    bottom = Math.max(bottom, box.bottom);
  }
  return right > left && bottom > top ? { width: right - left, height: bottom - top } : null;
}

/** The scale that fits `extent` (drawn at scale 1) into `room`, clamped. */
export function fitScale(
  extent: { width: number; height: number },
  room: { width: number; height: number },
): number {
  const scale = Math.min(room.width / extent.width, room.height / extent.height);
  return Math.min(ARENA_FIT_MAX, Math.max(ARENA_FIT_MIN, scale));
}

function setScale(surface: HTMLElement, mode: ArenaFitMode, scale: number) {
  surface.dataset.fit = mode;
  surface.style.setProperty('--dojo-cell-scale', mode === 'cells' ? scale.toFixed(3) : '1');
  surface.style.setProperty('--arena-board-zoom', mode === 'zoom' ? scale.toFixed(3) : '1');
}

/**
 * A playfield whose stylesheet sets `--arena-fit-height: none` (phones, where
 * the whole arena scrolls instead) grows with its board, so only its width
 * bounds the fit.
 */
function heightBounded(playfield: HTMLElement): boolean {
  return getComputedStyle(playfield).getPropertyValue('--arena-fit-height').trim() !== 'none';
}

/** Content-box size of the playfield, less the board surface's own padding and border. */
function roomFor(playfield: HTMLElement, surface: HTMLElement) {
  const field = getComputedStyle(playfield);
  const unbounded = !heightBounded(playfield);
  const card = getComputedStyle(surface);
  const sides = (style: CSSStyleDeclaration, a: string, b: string) =>
    parseFloat(style.getPropertyValue(a)) + parseFloat(style.getPropertyValue(b));
  return {
    width:
      playfield.clientWidth -
      sides(field, 'padding-left', 'padding-right') -
      sides(card, 'padding-left', 'padding-right') -
      sides(card, 'border-left-width', 'border-right-width'),
    height: unbounded
      ? Infinity
      : playfield.clientHeight -
        sides(field, 'padding-top', 'padding-bottom') -
        sides(card, 'padding-top', 'padding-bottom') -
        sides(card, 'border-top-width', 'border-bottom-width'),
  };
}

function overflow(playfield: HTMLElement): number {
  if (!playfield.clientWidth || !playfield.clientHeight) return 1;
  const across = playfield.scrollWidth / playfield.clientWidth;
  return heightBounded(playfield)
    ? Math.max(across, playfield.scrollHeight / playfield.clientHeight)
    : across;
}

/**
 * Scales the board to the largest size its stage holds, from 0.85× to 1.8×. Below 0.85× board text drops under ~9px, so a board that still does not fit scrolls instead.
 * It fits afresh on every level and whenever the stage changes size; while a
 * level is played it only ever shrinks, so a board never jumps bigger
 * mid-move — only out of the way of its own overflow.
 */
export function useArenaBoardFit(
  playfieldRef: RefObject<HTMLElement | null>,
  surfaceRef: RefObject<HTMLElement | null>,
  levelKey: string,
): void {
  useLayoutEffect(() => {
    const playfield = playfieldRef.current;
    const surface = surfaceRef.current;
    if (!playfield || !surface) return;

    let fitted = false;
    const fit = () => {
      const mode = arenaFitMode(surface);
      setScale(surface, mode, 1);
      if (mode === 'none') return;
      const extent = drawnExtent(surface);
      fitted = extent !== null;
      if (!extent) return;
      let scale = fitScale(extent, roomFor(playfield, surface));
      for (let pass = 0; pass < 3; pass += 1) {
        setScale(surface, mode, scale);
        const over = overflow(playfield);
        if (over <= 1.005 || scale <= ARENA_FIT_MIN) break;
        scale = Math.max(ARENA_FIT_MIN, (scale / over) * 0.98);
      }
    };

    fit();
    if (typeof ResizeObserver === 'undefined') return;
    // A playfield that grows with its board changes height on every fit, so
    // only its width counts as the room changing.
    const roomKey = () =>
      heightBounded(playfield)
        ? `${playfield.clientWidth}x${playfield.clientHeight}`
        : `${playfield.clientWidth}`;
    let room = roomKey();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = roomKey();
        if (next !== room || !fitted) {
          room = next;
          fit();
        } else if (overflow(playfield) > 1.005) {
          fit();
        }
      });
    });
    observer.observe(playfield);
    observer.observe(surface);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [playfieldRef, surfaceRef, levelKey]);
}
