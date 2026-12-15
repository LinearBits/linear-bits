import type { CSSProperties } from 'react';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { MOBILE_BREAKPOINT, POPOVER_GAP, VIEWPORT_MARGIN } from './authValidation';

// `innerWidth < MOBILE_BREAKPOINT` as a media query, so the browser tells us
// when the breakpoint is crossed instead of this hook reading layout on every
// resize frame for every mounted auth surface.
const AUTH_MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

export function useIsMobile(): boolean {
  return useMediaQuery(AUTH_MOBILE_QUERY);
}

export function computeAnchoredStyle(
  anchor: HTMLElement,
  panel: HTMLElement,
): Pick<CSSProperties, 'top' | 'right'> {
  const rect = anchor.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;

  let top = rect.bottom + POPOVER_GAP;
  if (top + panelRect.height > viewportH - VIEWPORT_MARGIN) {
    top = Math.max(VIEWPORT_MARGIN, rect.top - POPOVER_GAP - panelRect.height);
  }

  let right = viewportW - rect.right;
  const leftEdge = viewportW - right - panelRect.width;
  if (leftEdge < VIEWPORT_MARGIN) {
    right = viewportW - VIEWPORT_MARGIN - panelRect.width;
  }
  right = Math.max(VIEWPORT_MARGIN, right);

  return { top, right };
}
