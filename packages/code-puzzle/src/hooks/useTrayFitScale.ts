import { useLayoutEffect, type RefObject } from 'react';

const MIN_SCALE = 0.55;
const STEP = 0.05;

function floorToStep(scale: number): number {
  const clamped = Math.max(MIN_SCALE, Math.min(1, scale));
  return Math.max(MIN_SCALE, Math.floor((clamped + 1e-6) / STEP) * STEP);
}

/**
 * Shrinks tray pieces (via the `--tray-fit` CSS variable) until every block
 * fits the tray without scrolling. Below MIN_SCALE code stops being readable,
 * so the tray falls back to scrolling.
 *
 * Uses a 1–2 pass analytical secant solve (matching `puzzleFitScale.ts`)
 * instead of looping through up to 10 consecutive forced synchronous reflows.
 */
export function useTrayFitScale(
  trayRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  contentKey: unknown,
) {
  useLayoutEffect(() => {
    const el = trayRef.current;
    if (!el) return;
    if (!enabled) {
      el.style.removeProperty('--tray-fit');
      return;
    }

    const fit = () => {
      const ch = el.clientHeight;
      if (ch <= 0) return;
      el.style.setProperty('--tray-fit', '1');
      const h1 = el.scrollHeight;
      if (h1 <= ch + 2) return;

      const s1 = floorToStep(ch / h1);
      el.style.setProperty('--tray-fit', String(Math.round(s1 * 100) / 100));
      const h2 = el.scrollHeight;
      if (h2 <= ch + 2 || s1 <= MIN_SCALE) return;

      const denom = 1 - s1;
      const slope = denom > 1e-6 ? (h1 - h2) / denom : 0;
      const rawNext =
        slope > 0 ? (ch - (h1 - slope)) / slope : s1 * (ch / h2);
      const s2 = floorToStep(rawNext < s1 ? rawNext : s1 - STEP);
      const next = Math.max(MIN_SCALE, Math.round(s2 * 100) / 100);
      if (next !== s1) el.style.setProperty('--tray-fit', String(next));
    };

    fit();
    if (typeof ResizeObserver === 'undefined') return;
    let lastW = el.clientWidth;
    let lastH = el.clientHeight;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === lastW && el.clientHeight === lastH) return;
      lastW = el.clientWidth;
      lastH = el.clientHeight;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [trayRef, enabled, contentKey]);
}
