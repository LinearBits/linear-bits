import { useSyncExternalStore } from 'react';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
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

let cachedSession: GalleryPagerSession | null = null;
let sessionLoaded = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

// The session names the signed-out learner's plan and its title; the next
// account on this tab must not page through it.
onAccountStateCleared(() => clearGalleryPagerSession());

export function subscribeGalleryPagerSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The active pager session, re-rendering when it is recorded or cleared. */
export function useGalleryPagerSession(): GalleryPagerSession | null {
  return useSyncExternalStore(
    subscribeGalleryPagerSession,
    readGalleryPagerSession,
    readGalleryPagerSession,
  );
}

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Record the active gallery's problem sequence when opening an item or browsing. */
export function recordGalleryPagerSession(session: {
  itemIds: readonly string[];
  filterDescription?: string | undefined;
  scope?: string | null | undefined;
  source?: PagerSessionSource | undefined;
  planId?: string | undefined;
  shuffled?: boolean | undefined;
  todoOnly?: boolean | undefined;
}): void {
  if (!session.itemIds || session.itemIds.length === 0) {
    clearGalleryPagerSession();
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
  const previous = readGalleryPagerSession();
  // The library re-records on every render pass that rebuilds its rows; an
  // identical list must not wake every pager subscriber.
  if (previous && sameSession(previous, payload)) return;
  cachedSession = payload;
  sessionLoaded = true;
  try {
    sessionStore()?.setItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION, JSON.stringify(payload));
  } catch {
    /* private mode */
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

/** Read the active gallery sequence from memory or sessionStorage. */
export function readGalleryPagerSession(): GalleryPagerSession | null {
  if (sessionLoaded) return cachedSession;
  sessionLoaded = true;
  const raw = sessionStore()?.getItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION);
  if (!raw) {
    cachedSession = null;
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.itemIds)) {
      cachedSession = null;
      return null;
    }
    const itemIds = parsed.itemIds.filter((id): id is string => typeof id === 'string');
    if (itemIds.length === 0) {
      cachedSession = null;
      return null;
    }
    cachedSession = {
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
    return cachedSession;
  } catch {
    cachedSession = null;
    return null;
  }
}

/** Clear active gallery session. */
export function clearGalleryPagerSession(): void {
  const had = readGalleryPagerSession() !== null;
  cachedSession = null;
  sessionLoaded = true;
  try {
    sessionStore()?.removeItem(STORAGE_KEYS.STUDIO_GALLERY_PAGER_SESSION);
  } catch {
    /* private mode */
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
): Item[] | undefined {
  if (!itemId) return undefined;
  const session = readGalleryPagerSession();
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
export function syncGallerySessionItemStep(targetItemId: string): void {
  const session = readGalleryPagerSession();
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
