import { useCallback } from 'react';
import type { ServiceSurface } from '@/surfaces/marketing/company-site/data/company';
import { useSession } from '@/surfaces/marketing/company-site/shell/SessionProvider';

/** Anchor attrs that open destinations on another origin in a new tab.
 *  This page is part of the app, so same-origin product links, in-page
 *  hashes and mailto/tel links stay in the same tab. */
export function newTabProps(
  href: string,
): { target: '_blank'; rel: 'noopener noreferrer' } | Record<string, never> {
  if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
    return {};
  }
  if (isSameOrigin(href)) return {};
  return { target: '_blank', rel: 'noopener noreferrer' };
}

function isSameOrigin(href: string): boolean {
  if (href.startsWith('/') && !href.startsWith('//')) return true;
  if (typeof location === 'undefined') return false;
  try {
    return new URL(href, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

export interface ServiceHrefResolvers {
  appUrl: (path?: string) => string;
  jobUrl: (path?: string) => string;
  erpUrl: (path?: string) => string | null;
}

/**
 * Resolves a (surface, appPath) pair to its live URL. Shared by product cards,
 * app tiles, the header menu and the command palette so every link points at
 * the same place wherever it is rendered. Pure so catalog tests can assert
 * destinations.
 */
export function resolveSurfaceHref(
  surface: ServiceSurface | undefined,
  appPath: string | undefined,
  urls: ServiceHrefResolvers,
): string {
  const path = appPath ?? '';
  switch (surface) {
    case 'job':
      return urls.jobUrl(path);
    case 'erp':
      return urls.erpUrl(path) ?? '#contact';
    default:
      return urls.appUrl(path);
  }
}

/** Resolves any `{ surface, appPath }` entry (a product or an app tile) against the live hosts. */
export function useSurfaceHref(): (entry: {
  surface?: ServiceSurface;
  appPath?: string;
}) => string {
  const { appUrl, jobUrl, erpUrl } = useSession();
  return useCallback(
    (entry) => resolveSurfaceHref(entry.surface, entry.appPath, { appUrl, jobUrl, erpUrl }),
    [appUrl, jobUrl, erpUrl],
  );
}
