import {
  getAppBasePath,
  pathnameRest,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import { useCallback, useEffect, useState } from 'react';

function readUrlToken(pageSegment: string): string {
  if (typeof location === 'undefined') return '';
  if (pathnameRest(location.pathname) !== pageSegment) return '';
  const params = new URLSearchParams(location.search);
  return params.get('token')?.trim() ?? '';
}

function removeUrlToken(pageSegment: string): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  if (pathnameRest(location.pathname) !== pageSegment) return;
  const params = new URLSearchParams(location.search);
  if (!params.has('token')) return;
  params.delete('token');
  const query = params.toString();
  replaceAppUrl(`${getAppBasePath()}/${pageSegment}${query ? `?${query}` : ''}${location.hash}`);
}

const HELD_TOKEN_TTL_MS = 15 * 60 * 1000;

function heldTokenKey(pageSegment: string): string {
  return `lp:one-time-token:${pageSegment}`;
}

function holdToken(pageSegment: string, token: string): void {
  try {
    sessionStorage.setItem(
      heldTokenKey(pageSegment),
      JSON.stringify({ token, expires: Date.now() + HELD_TOKEN_TTL_MS }),
    );
  } catch {
    // Storage denied: the token still works until the page unloads.
  }
}

function readHeldToken(pageSegment: string): string {
  try {
    const raw = sessionStorage.getItem(heldTokenKey(pageSegment));
    if (!raw) return '';
    const held = JSON.parse(raw) as { token?: unknown; expires?: unknown };
    if (typeof held.token === 'string' && typeof held.expires === 'number') {
      if (held.expires > Date.now()) return held.token;
    }
    sessionStorage.removeItem(heldTokenKey(pageSegment));
  } catch {
    // Unreadable or denied storage is the same as nothing held.
  }
  return '';
}

/** Forget a token kept for a sign-in round trip, once it has been spent. */
export function forgetHeldToken(pageSegment: string): void {
  try {
    sessionStorage.removeItem(heldTokenKey(pageSegment));
  } catch {
    // Nothing to drop.
  }
}

/**
 * Token in hand, a way to drop it, and whether its owning route is active.
 *
 * The token is read from `?token=` and immediately removed from the address
 * bar: leaving it there would persist a live capability in browser history,
 * bookmarks, screenshots and server access logs.
 *
 * `surviveRedirect` keeps the token in this tab's session storage for a few
 * minutes. A page that asks the visitor to sign in first needs it: an OAuth
 * sign-in unloads the page and returns to the already-stripped URL.
 */
export function useOneTimeToken(
  pageSegment: string,
  options: { surviveRedirect?: boolean } = {},
): [string, () => void, boolean] {
  const surviveRedirect = options.surviveRedirect === true;
  const [token, setToken] = useState(
    () => readUrlToken(pageSegment) || (surviveRedirect ? readHeldToken(pageSegment) : ''),
  );
  const [routeActive, setRouteActive] = useState(
    () => typeof location !== 'undefined' && pathnameRest(location.pathname) === pageSegment,
  );
  useEffect(() => {
    const initial = readUrlToken(pageSegment);
    if (initial && surviveRedirect) holdToken(pageSegment, initial);
    removeUrlToken(pageSegment);
    const sync = () => {
      const active = pathnameRest(location.pathname) === pageSegment;
      setRouteActive(active);
      if (!active) {
        if (surviveRedirect) forgetHeldToken(pageSegment);
        setToken('');
        return;
      }
      // Only adopt a *new* token from the URL. The token is stripped on read,
      // so an owning-route replaceState must not clear the one in hand.
      const next = readUrlToken(pageSegment);
      if (!next) return;
      setToken(next);
      if (surviveRedirect) holdToken(pageSegment, next);
      removeUrlToken(pageSegment);
    };
    sync();
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, [pageSegment, surviveRedirect]);
  const drop = useCallback(() => {
    forgetHeldToken(pageSegment);
    setToken('');
  }, [pageSegment]);
  return [token, drop, routeActive];
}
