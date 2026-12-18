import type { MouseEvent } from 'react';
import { decodeRoutePart, getAppBasePath, navigateToAppUrl } from '@/lib/navigation/appRoute';
import { scrollPageToTop } from '@/lib/navigation/pageScroll';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';

export type LandingNavigate = (href: string, event?: MouseEvent<HTMLAnchorElement>) => void;

export function isPlainLeftClick(event: MouseEvent<HTMLElement>): boolean {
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

export function revealLandingSectionElement(target: HTMLElement): void {
  if (target instanceof HTMLDetailsElement) target.open = true;
  const enclosingDetails = target.closest('details');
  if (enclosingDetails) enclosingDetails.open = true;
  target.scrollIntoView({
    block: 'start',
    behavior: readReducedMotion() ? 'instant' : 'smooth',
  });
}

function cleanPathname(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

function writeSamePageUrl(
  nextHref: string,
  event: MouseEvent<HTMLAnchorElement>,
  onNavigate?: LandingNavigate,
): void {
  if (typeof window === 'undefined') return;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (current === nextHref) return;
  if (onNavigate) {
    onNavigate(nextHref, event);
    return;
  }
  navigateToAppUrl(nextHref);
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
    const id = decodeRoutePart(href.slice(1));
    if (!id || id === 'top') {
      event.preventDefault();
      if (typeof window !== 'undefined' && window.location.hash) {
        writeSamePageUrl(`${window.location.pathname}${window.location.search}`, event, onNavigate);
      }
      scrollPageToTop(event.currentTarget);
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      event.preventDefault();
      if (typeof window !== 'undefined') {
        writeSamePageUrl(
          `${window.location.pathname}${window.location.search}#${encodeURIComponent(id)}`,
          event,
          onNavigate,
        );
      }
      revealLandingSectionElement(target);
    }
    return;
  }
  if (/^(?:https?:|mailto:)/.test(href)) return;

  if (typeof window !== 'undefined') {
    let parsed: URL | null = null;
    try {
      parsed = new URL(href, window.location.origin);
    } catch {
      parsed = null;
    }

    if (parsed && parsed.origin === window.location.origin) {
      const currentPath = cleanPathname(window.location.pathname);
      const targetPath = cleanPathname(parsed.pathname);
      const rootPath = cleanPathname(landingHref('/'));
      const companyPath = cleanPathname(landingHref('/company'));
      const homePath = cleanPathname(landingHref('/home'));
      const targetId = parsed.hash ? decodeRoutePart(parsed.hash.slice(1)) : '';
      const samePage = targetPath === currentPath && parsed.search === window.location.search;
      const rootAnchorOnSiblingLanding =
        Boolean(targetId) &&
        targetPath === rootPath &&
        !parsed.search &&
        (currentPath === companyPath || currentPath === homePath);

      if (samePage || rootAnchorOnSiblingLanding) {
        if (targetId) {
          if (targetId === 'top') {
            event.preventDefault();
            writeSamePageUrl(
              `${window.location.pathname}${window.location.search}`,
              event,
              onNavigate,
            );
            scrollPageToTop(event.currentTarget);
            return;
          }
          const target = document.getElementById(targetId);
          if (target) {
            event.preventDefault();
            const stayPath = rootAnchorOnSiblingLanding
              ? window.location.pathname
              : parsed.pathname;
            const staySearch = rootAnchorOnSiblingLanding ? window.location.search : parsed.search;
            writeSamePageUrl(`${stayPath}${staySearch}${parsed.hash}`, event, onNavigate);
            revealLandingSectionElement(target);
            return;
          }
        } else if (samePage) {
          event.preventDefault();
          if (window.location.hash) {
            writeSamePageUrl(`${parsed.pathname}${parsed.search}`, event, onNavigate);
          }
          scrollPageToTop(event.currentTarget);
          return;
        }
      }
    }
  }

  if (onNavigate) {
    onNavigate(href, event);
    return;
  }
  event.preventDefault();
  navigateToAppUrl(href);
}
