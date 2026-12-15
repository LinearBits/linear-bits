import { useLayoutEffect, type RefObject } from 'react';

/** Below this, code stops being readable and the column scrolls instead. */
export const PUZZLE_FIT_MIN = 0.36;

const FIT_PORTS = [
  '.assemble-block-board',
  '.assemble-order-list',
  '.assemble-blanks-skeleton',
  '.assemble-blanks-tray',
  '.reassemble-col .assembled',
  '.reassemble-col .tray',
] as const;

interface PendingPort {
  el: HTMLElement;
  ch: number;
  h1: number;
  s1: number;
  s2?: number;
  slope?: number;
}

/**
 * Sets `--puzzle-fit` so the piece box zooms down until it fits the scrollport.
 * The largest scale that fits wins; the floor keeps a long solution readable
 * and lets that column scroll.
 *
 * Uses batched reads before writes and an analytical 1–2 pass secant solve
 * instead of 9–10 consecutive forced reflows per scrollport.
 */
export function fitPuzzlePorts(root: ParentNode) {
  const ports = FIT_PORTS.flatMap((sel) => [...root.querySelectorAll<HTMLElement>(sel)]);
  if (ports.length === 0) return;

  // Pass 0 — batch read dimensions, then batch reset eligible ports to scale 1.
  const eligible: Array<{ el: HTMLElement; ch: number }> = [];
  const cleared: HTMLElement[] = [];
  for (const el of ports) {
    const ch = el.clientHeight;
    const cw = el.clientWidth;
    if (ch < 8 || cw < 8) {
      cleared.push(el);
    } else {
      eligible.push({ el, ch });
    }
  }
  for (const el of cleared) el.style.removeProperty('--puzzle-fit');
  if (eligible.length === 0) return;
  for (const { el } of eligible) el.style.setProperty('--puzzle-fit', '1');

  // Pass 1 — batch read full-size scrollHeight, compute initial analytical ratio.
  const pass1: PendingPort[] = [];
  const fitsAtOne: HTMLElement[] = [];
  for (const { el, ch } of eligible) {
    const h1 = el.scrollHeight;
    if (h1 <= ch + 1) {
      fitsAtOne.push(el);
    } else {
      const s1 = Math.max(PUZZLE_FIT_MIN, Math.min(1, ch / h1));
      pass1.push({ el, ch, h1, s1 });
    }
  }
  for (const el of fitsAtOne) el.style.removeProperty('--puzzle-fit');
  if (pass1.length === 0) return;
  for (const item of pass1) item.el.style.setProperty('--puzzle-fit', item.s1.toFixed(3));

  // Pass 2 — batch read after initial scale and solve linear chrome+content model.
  const pass2: PendingPort[] = [];
  for (const item of pass1) {
    const h2 = item.el.scrollHeight;
    const overflowsAtS1 = h2 > item.ch + 1;
    if (item.s1 <= PUZZLE_FIT_MIN && overflowsAtS1) continue;
    const denom = 1 - item.s1;
    const slope = denom > 1e-6 ? (item.h1 - h2) / denom : 0;
    let s2: number;
    if (slope > 0) {
      const chrome = item.h1 - slope;
      s2 = Math.max(PUZZLE_FIT_MIN, Math.min(1, (item.ch - chrome) / slope));
    } else {
      s2 = overflowsAtS1 ? PUZZLE_FIT_MIN : item.s1;
    }
    if (!overflowsAtS1 && Math.abs(s2 - item.s1) < 0.002) continue;
    item.s2 = s2;
    item.slope = slope;
    pass2.push(item);
  }
  if (pass2.length === 0) return;
  for (const item of pass2) item.el.style.setProperty('--puzzle-fit', item.s2!.toFixed(3));

  // Pass 3 (final safety guard for discrete line-wrap jumps) — batch read, at most 1 downward nudge.
  const nudges: Array<{ el: HTMLElement; scale: number }> = [];
  for (const item of pass2) {
    const h3 = item.el.scrollHeight;
    const s2 = item.s2!;
    if (h3 > item.ch + 1 && s2 > PUZZLE_FIT_MIN) {
      const adjusted =
        item.slope && item.slope > 0
          ? s2 - (h3 - item.ch) / item.slope - 0.002
          : s2 * (item.ch / h3) - 0.002;
      nudges.push({ el: item.el, scale: Math.max(PUZZLE_FIT_MIN, adjusted) });
    }
  }
  for (const { el, scale } of nudges) {
    el.style.setProperty('--puzzle-fit', scale.toFixed(3));
  }
}

/** Keep the open drill's pieces inside the pane as the column or the pieces change. */
export function usePuzzleFit(rootRef: RefObject<HTMLElement | null>, key: unknown) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame = 0;
    const run = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fitPuzzlePorts(root));
    };
    fitPuzzlePorts(root);
    let lastWidth = root.clientWidth;
    let lastHeight = root.clientHeight;
    const ro =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            const w = root.clientWidth;
            const h = root.clientHeight;
            if (w === lastWidth && h === lastHeight) return;
            lastWidth = w;
            lastHeight = h;
            run();
          });
    ro?.observe(root);
    const mo = new MutationObserver(run);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      ro?.disconnect();
      mo.disconnect();
    };
  }, [rootRef, key]);
}
