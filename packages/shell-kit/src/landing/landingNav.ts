import type { MouseEvent } from 'react';

export type LandingNavigate = (href: string, event?: MouseEvent<HTMLAnchorElement>) => void;

export function isPlainLeftClick(event: MouseEvent<Element>): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export function normalizeLandingBasePath(rawBase?: string): string {
  const base = (rawBase ?? (import.meta.env.BASE_URL || '/')).trim() || '/';
  if (base === '/') return '';
  return base.endsWith('/') ? base.slice(0, -1) : base;
}

export function landingHref(path: string, baseOverride?: string): string {
  const assetBase = normalizeLandingBasePath(baseOverride);
  // The standalone routers already include the product segment in every route.
  const base = assetBase === '/erp' || assetBase === '/jobs' ? '' : assetBase;
  if (!path) return base || '/';
  if (/^(?:https?:|mailto:|#)/.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return base ? `${base}${normalized}` : normalized;
}

export function handleLandingLinkClick(
  href: string,
  event: MouseEvent<HTMLAnchorElement>,
  onNavigate?: LandingNavigate,
): void {
  if (!isPlainLeftClick(event)) return;
  if (href.startsWith('#')) {
    const id = href.slice(1);
    let decoded = id;
    if (id) {
      try {
        decoded = decodeURIComponent(id);
      } catch {
        decoded = id;
      }
    }
    const target = decoded ? document.getElementById(decoded) : null;
    if (target) {
      event.preventDefault();
      target.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    return;
  }
  if (/^(?:https?:|mailto:)/.test(href)) return;
  if (onNavigate) {
    event.preventDefault();
    onNavigate(href, event);
  }
}
