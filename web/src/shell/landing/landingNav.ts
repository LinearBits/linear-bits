import type { MouseEvent } from 'react';
import { getAppBasePath, navigateToAppUrl } from '@/lib/navigation/appRoute';

export type LandingNavigate = (href: string, event?: MouseEvent<HTMLAnchorElement>) => void;

function isPlainLeftClick(event: MouseEvent<HTMLAnchorElement>): boolean {
  return !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0;
}

/** Prefix same-origin route paths with the app base path when configured. */
export function landingHref(path: string): string {
  if (!path) return getAppBasePath() || '/';
  if (/^(?:https?:|mailto:|#)/.test(path)) return path;
  const base = getAppBasePath();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${normalized}` : normalized;
}

/**
 * Handles plain left-clicks client-side so Level 1 ↔ Level 2 ↔ Level 3 transitions
 * stay instant while preserving Cmd/Ctrl/Shift/middle-click new-tab behavior.
 */
export function handleLandingLinkClick(
  href: string,
  event: MouseEvent<HTMLAnchorElement>,
  onNavigate?: LandingNavigate,
): void {
  if (!isPlainLeftClick(event)) return;
  if (href.startsWith('#')) {
    const target = document.getElementById(href.slice(1));
    if (target) {
      event.preventDefault();
      target.scrollIntoView({ block: 'start' });
    }
    return;
  }
  if (/^(?:https?:|mailto:)/.test(href)) return;
  if (onNavigate) {
    onNavigate(href, event);
    return;
  }
  event.preventDefault();
  navigateToAppUrl(href);
}
