import { useSyncExternalStore } from 'react';
import { subscribeAppUrl } from './appRoute';

/**
 * Every way the address bar can move: browser Back/Forward (`popstate`), a
 * native fragment jump (`hashchange` — an `<a href="#…">` click), and the app's
 * own `pushAppUrl`/`replaceAppUrl` writes, which fire neither event.
 */
export function subscribeAppLocation(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('popstate', listener);
  window.addEventListener('hashchange', listener);
  const unsubscribe = subscribeAppUrl(listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener('hashchange', listener);
    unsubscribe();
  };
}

// One window subscription fanned out to every always-mounted reader of the
// address bar (cookie banner, AI-key nudge, extension host, CMS slug…), where
// each used to own its own popstate listener and app-url subscription.
const locationListeners = new Set<() => void>();
let detachLocation: (() => void) | null = null;

function notifyLocationListeners(): void {
  for (const listener of [...locationListeners]) listener();
}

/** {@link subscribeAppLocation} through one shared subscription, for `useSyncExternalStore`. */
export function subscribeSharedAppLocation(listener: () => void): () => void {
  if (locationListeners.size === 0) detachLocation = subscribeAppLocation(notifyLocationListeners);
  locationListeners.add(listener);
  return () => {
    locationListeners.delete(listener);
    if (locationListeners.size === 0) {
      detachLocation?.();
      detachLocation = null;
    }
  };
}

const readPathname = () => (typeof location === 'undefined' ? '' : location.pathname);
const readSearch = () => (typeof location === 'undefined' ? '' : location.search);
const serverValue = () => '';

/** The current `location.pathname`, re-rendering when it changes. */
export function useAppPathname(): string {
  return useSyncExternalStore(subscribeSharedAppLocation, readPathname, serverValue);
}

/** The current `location.search`, re-rendering when it changes. */
export function useAppSearch(): string {
  return useSyncExternalStore(subscribeSharedAppLocation, readSearch, serverValue);
}
