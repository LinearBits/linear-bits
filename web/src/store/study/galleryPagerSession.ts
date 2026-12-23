import { useCallback, useSyncExternalStore } from 'react';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { isRecord } from '@/lib/utils/isRecord';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { readLibraryViewState, writeLibraryViewState } from './studioGalleryPrefs';
import { LIBRARY_PAGE_SIZE } from './studioLibraryRows';

/** Where the learner picked the list they are stepping through. */
export type PagerSessionSource = 'library' | 'practice';

export interface GalleryPagerSession {
  /** Ordered list of item IDs matching the user's active gallery view. */
  itemIds: readonly string[];
  /** Library filters, or a Practice set opened from the Practice hub. */
  source: PagerSessionSource;
  /** Practice set the list belongs to (practice only). */
  planId?: string | undefined;
  /** Practice order is a shuffled pass, not the set's own order. */
  shuffled?: boolean | undefined;
  /** Practice paging skips problems already marked done. */
  todoOnly?: boolean | undefined;
  /** Optional human label, e.g. "Library · 381 problems" or "Library · 3 filters" */
  filterDescription?: string | undefined;
  /** Active scope key e.g. trackId/categoryId or null */
  scope?: string | null | undefined;
  /** Timestamp when recorded */
  timestamp: number;
}

const GALLERY_PAGER_CHANGED_EVENT = 'linear-pad:gallery-pager-session-changed';

interface GalleryPagerCacheState {
  cachedSession: GalleryPagerSession | null;
  sessionLoaded: boolean;
  readonly listeners: Set<() => void>;
}

const GALLERY_PAGER_TOKEN = createRuntimeToken<GalleryPagerCacheState>(
  'store/study/galleryPagerSession',
);

function notify(state?: GalleryPagerCacheState): void {
  if (state) {
    for (const listener of [...state.listeners]) listener();
  }
  if (typeof window !== 'undefined' && typeof Event === 'function') {
    window.dispatchEvent(new Event(GALLERY_PAGER_CHANGED_EVENT));
  }
}

function stateOf(runtime: AppRuntime): GalleryPagerCacheState {
  return runtime.get(GALLERY_PAGER_TOKEN, (rt) => {
    const state: GalleryPagerCacheState = {
      cachedSession: null,
      sessionLoaded: false,
      listeners: new Set(),
    };
    const clear = () => {
      state.cachedSession = null;
      state.sessionLoaded = false;
      for (const listener of [...state.listeners]) listener();
    };
    const onExternalChange = () => {
      state.cachedSession = null;
      state.sessionLoaded = false;
      for (const listener of [...state.listeners]) listener();
    };
    rt.onAccountReset(clear);
    onAccountStateCleared(clear);
    if (typeof window !== 'undefined') {
      window.addEventListener(GALLERY_PAGER_CHANGED_EVENT, onExternalChange);
    }
    return state;
  });
}

// The session names the signed-out learner's plan and its title; the next
// account on this tab must not page through it.
onAccountStateCleared(() => {
  try {
    sessionStore()?.removeItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION);
  } catch {
    /* private mode */
  }
});

export function subscribeGalleryPagerSession(
  listener: () => void,
  runtime?: AppRuntime,
): () => void {
  if (runtime) {
    const state = stateOf(runtime);
    state.listeners.add(listener);
    return () => {
      state.listeners.delete(listener);
    };
  }
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(GALLERY_PAGER_CHANGED_EVENT, handler);
  return () => {
    window.removeEventListener(GALLERY_PAGER_CHANGED_EVENT, handler);
  };
}

/** The active pager session, re-rendering when it is recorded or cleared. */
export function useGalleryPagerSession(): GalleryPagerSession | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeGalleryPagerSession(listener, runtime),
    [runtime],
  );
  const read = useCallback(() => readGalleryPagerSession(runtime), [runtime]);
  return useSyncExternalStore(subscribe, read, read);
}

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

function parseSessionRaw(raw: string | null | undefined): GalleryPagerSession | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.itemIds)) return null;
    const itemIds = parsed.itemIds.filter((id): id is string => typeof id === 'string');
    if (itemIds.length === 0) return null;
    return {
      itemIds,
      source: parsed.source === 'practice' ? 'practice' : 'library',
      ...(typeof parsed.planId === 'string' ? { planId: parsed.planId } : {}),
      ...(parsed.shuffled === true ? { shuffled: true } : {}),
      ...(parsed.todoOnly === true ? { todoOnly: true } : {}),
      filterDescription:
        typeof parsed.filterDescription === 'string' ? parsed.filterDescription : undefined,
      scope: typeof parsed.scope === 'string' ? parsed.scope : null,
      timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : Date.now(),
    };
  } catch {
    return null;
  }
}

/** Record the active gallery's problem sequence when opening an item or browsing. */
export function recordGalleryPagerSession(
  session: {
    itemIds: readonly string[];
    filterDescription?: string | undefined;
    scope?: string | null | undefined;
    source?: PagerSessionSource | undefined;
    planId?: string | undefined;
    shuffled?: boolean | undefined;
    todoOnly?: boolean | undefined;
  },
  runtime?: AppRuntime,
): void {
  if (!session.itemIds || session.itemIds.length === 0) {
    clearGalleryPagerSession(runtime);
    return;
  }
  const payload: GalleryPagerSession = {
    itemIds: session.itemIds,
    source: session.source ?? 'library',
    filterDescription: session.filterDescription,
    scope: session.scope ?? null,
    timestamp: Date.now(),
    ...(session.planId ? { planId: session.planId } : {}),
    ...(session.shuffled ? { shuffled: true } : {}),
    ...(session.todoOnly ? { todoOnly: true } : {}),
  };
  const previous = readGalleryPagerSession(runtime);
  // The library re-records on every render pass that rebuilds its rows; an
  // identical list must not wake every pager subscriber.
  if (previous && sameSession(previous, payload)) return;
  try {
    sessionStore()?.setItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION, JSON.stringify(payload));
  } catch {
    /* private mode */
  }
  if (runtime) {
    const state = stateOf(runtime);
    state.cachedSession = payload;
    state.sessionLoaded = true;
    notify(state);
    return;
  }
  notify();
}

function sameSession(a: GalleryPagerSession, b: GalleryPagerSession): boolean {
  return (
    a.source === b.source &&
    a.planId === b.planId &&
    Boolean(a.shuffled) === Boolean(b.shuffled) &&
    Boolean(a.todoOnly) === Boolean(b.todoOnly) &&
    a.filterDescription === b.filterDescription &&
    (a.scope ?? null) === (b.scope ?? null) &&
    a.itemIds.length === b.itemIds.length &&
    a.itemIds.every((id, index) => id === b.itemIds[index])
  );
}

/** Read the active gallery sequence from runtime cache or sessionStorage. */
export function readGalleryPagerSession(runtime?: AppRuntime): GalleryPagerSession | null {
  if (runtime) {
    const state = stateOf(runtime);
    if (state.sessionLoaded) return state.cachedSession;
    state.sessionLoaded = true;
    state.cachedSession = parseSessionRaw(
      sessionStore()?.getItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION),
    );
    return state.cachedSession;
  }
  return parseSessionRaw(sessionStore()?.getItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION));
}

/** Clear active gallery session. */
export function clearGalleryPagerSession(runtime?: AppRuntime): void {
  const had = readGalleryPagerSession(runtime) !== null;
  try {
    sessionStore()?.removeItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION);
  } catch {
    /* private mode */
  }
  if (runtime) {
    const state = stateOf(runtime);
    state.cachedSession = null;
    state.sessionLoaded = true;
    if (had) notify(state);
    return;
  }
  if (had) notify();
}

/**
 * Returns the resolved items for the active gallery sequence if `itemId` is part of it.
 * This is consumed by the problem pager so stepping inside a problem exactly matches
 * the gallery list from the previous page.
 */
export function getActiveGalleryPagerItems(
  catalog: Catalog,
  itemId: string | undefined,
  runtime?: AppRuntime,
): Item[] | undefined {
  if (!itemId) return undefined;
  const session = readGalleryPagerSession(runtime);
  if (!session || !session.itemIds.includes(itemId)) return undefined;

  const items: Item[] = [];
  for (const id of session.itemIds) {
    const item = catalog.getItem(id);
    if (item) items.push(item);
  }
  return items.length > 0 ? items : undefined;
}

/**
 * When stepping problems inside the pager, sync the gallery's return state
 * (lastOpenedId and page index) so returning to the gallery opens right on this problem.
 */
export function syncGallerySessionItemStep(targetItemId: string, runtime?: AppRuntime): void {
  const session = readGalleryPagerSession(runtime);
  // A practice set returns to its plan, not to a library page.
  if (!session || session.source !== 'library') return;
  const targetIndex = session.itemIds.indexOf(targetItemId);
  if (targetIndex < 0) return;

  const saved = readLibraryViewState();
  const page = Math.floor(targetIndex / LIBRARY_PAGE_SIZE);
  writeLibraryViewState({
    ...saved,
    lastOpenedId: targetItemId,
    page,
  });
}
