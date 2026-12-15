import { useLayoutEffect, type RefObject } from 'react';

const MIN_SCALE = 0.55;
const STEP = 0.05;

/**
 * Shrinks tray pieces (via the `--tray-fit` CSS variable) until every block
 * fits the tray without scrolling. Below MIN_SCALE code stops being readable,
 * so the tray falls back to scrolling.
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
      let scale = 1;
      el.style.setProperty('--tray-fit', '1');
      while (scale > MIN_SCALE && el.scrollHeight > el.clientHeight + 2) {
        scale = Math.max(MIN_SCALE, Math.round((scale - STEP) * 100) / 100);
        el.style.setProperty('--tray-fit', String(scale));
      }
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
