/**
 * Open tabs for the shell tab strip.
 *
 * Only the list is persisted. The active tab is derived from the address bar by
 * `useAppTabs`.
 *
 * With "Clear tabs on quit" (default), the list lives in sessionStorage so
 * closing the browser tab drops it; refresh within the same tab keeps it.
 * Cross-window sharing is disabled in that mode. Turn the preference off to
 * restore durable localStorage persistence and cross-tab sync.
 */
import {
  createSyncStore as createSyncStoreCore,
  type SyncStore,
} from '@linearbits/shared/store/createSyncStore';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { isUnknownCatalogItem } from '@/store/navigation/shareState';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  appTabsClearOnQuitStore,
  isClearTabsOnQuit,
  setClearTabsOnQuitPreference,
} from './appTabsClearOnQuitStore';
import { fallbackTitleForUrl, sanitizeTabUrl, tabKeyForUrl } from './tabIdentity';

export interface AppTab {
  /** Stable identity from {@link tabKeyForUrl}; unique within the list. */
  key: string;
  /** Most recent URL seen for this tab, including in-tab state to restore. */
  url: string;
  title: string;
  /** Pinned tabs survive eviction, Close others and Close to the right. */
  pinned: boolean;
  /** Last activation, for LRU eviction once the cap is reached. */
  usedAt: number;
}

/** Cap the strip so it stays scannable; past this, least-recently-used unpinned tabs go first. */
export const MAX_TABS = 6;

const KEY = STORAGE_KEYS.APP_TABS;

function sessionStore(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function readSessionJson<T>(fallback: T): T {
  const storage = sessionStore();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(KEY);
    if (raw == null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeSessionJson(value: unknown): void {
  const storage = sessionStore();
  if (!storage) return;
  try {
    storage.setItem(KEY, JSON.stringify(value));
  } catch {
    // persistence failures should not block the strip
  }
}

function removeSessionValue(): void {
  try {
    sessionStore()?.removeItem(KEY);
  } catch {
    // ignore
  }
}

function readTabsRaw(): unknown {
  return isClearTabsOnQuit() ? readSessionJson<unknown>([]) : readStorageJson<unknown>(KEY, []);
}

function writeTabsRaw(tabs: AppTab[]): void {
  if (isClearTabsOnQuit()) {
    writeSessionJson(tabs);
    removeStorageValue(KEY);
    return;
  }
  writeStorageJson(KEY, tabs);
  removeSessionValue();
}

const STUDIO_ITEM_PREFIX = 'workspace:item:';

/**
 * A studio tab for an item no catalog has ever heard of — what a typo or a
 * truncated share link (`?item=pat`) opens. The strip persists tab URLs, so
 * without this the dead document outlives the address bar that made it.
 */
function isDeadStudioTabKey(key: string): boolean {
  if (!key.startsWith(STUDIO_ITEM_PREFIX)) return false;
  return isUnknownCatalogItem(key.slice(STUDIO_ITEM_PREFIX.length));
}

/**
 * Drop dead studio tabs, except the one the address bar is on: the app owns
 * leaving a bad URL, and pruning the tab under it would only make it reopen.
 * Returns `tabs` untouched when there is nothing to drop, so callers can treat
 * an unchanged reference as a no-op.
 */
function pruneDeadStudioTabs(tabs: AppTab[], keepKey: string): AppTab[] {
  if (!tabs.some((tab) => tab.key !== keepKey && isDeadStudioTabKey(tab.key))) return tabs;
  return tabs.filter((tab) => tab.key === keepKey || !isDeadStudioTabKey(tab.key));
}

/** Track/category selection is in-tab Library state, not a second document. */
function isLibraryTabKey(key: string): boolean {
  return key === 'workspace:gallery' || key.startsWith('workspace:track:');
}

function sharesTabSlot(left: string, right: string): boolean {
  return left === right || (isLibraryTabKey(left) && isLibraryTabKey(right));
}

function cleanTab(value: unknown): AppTab | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<AppTab>;
  const rawUrl = typeof raw.url === 'string' ? raw.url.trim() : '';
  if (!rawUrl) return null;
  // Strip capability tokens before they ever hit the in-memory list (and before
  // they are written back). Older localStorage rows may still carry guestToken.
  const url = sanitizeTabUrl(rawUrl);
  // Re-derive the key rather than trusting it: identity rules can change between
  // releases, and a stale key would leave a tab that no navigation can ever match.
  const key = tabKeyForUrl(url);
  if (!key) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const usedAt = typeof raw.usedAt === 'number' && Number.isFinite(raw.usedAt) ? raw.usedAt : 0;
  return {
    key,
    url,
    title: title || fallbackTitleForUrl(url),
    pinned: raw.pinned === true,
    usedAt,
  };
}

/**
 * Drop unpinned tabs until the list fits the cap, keeping pinned tabs and the
 * most recently used unpinned ones. Strip order among survivors is unchanged.
 * When pins alone exceed the cap, keep every pin (same as live eviction).
 */
function trimToCap(tabs: AppTab[]): AppTab[] {
  if (tabs.length <= MAX_TABS) return tabs;
  const pinnedCount = tabs.reduce((count, tab) => count + (tab.pinned ? 1 : 0), 0);
  if (pinnedCount >= MAX_TABS) return tabs.filter((tab) => tab.pinned);
  const unpinnedSlots = MAX_TABS - pinnedCount;
  const keepUnpinned = new Set(
    tabs
      .filter((tab) => !tab.pinned)
      .sort((a, b) => b.usedAt - a.usedAt || a.key.localeCompare(b.key))
      .slice(0, unpinnedSlots)
      .map((tab) => tab.key),
  );
  return tabs.filter((tab) => tab.pinned || keepUnpinned.has(tab.key));
}

function clampTabs(value: unknown): AppTab[] {
  if (!Array.isArray(value)) return [];
  const out: AppTab[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const tab = cleanTab(entry);
    if (!tab || seen.has(tab.key)) continue;
    const libraryIndex = isLibraryTabKey(tab.key)
      ? out.findIndex((candidate) => isLibraryTabKey(candidate.key))
      : -1;
    if (libraryIndex >= 0) {
      const current = out[libraryIndex] as AppTab;
      if (tab.usedAt >= current.usedAt) {
        out[libraryIndex] = { ...tab, pinned: current.pinned || tab.pinned };
      } else if (tab.pinned && !current.pinned) {
        out[libraryIndex] = { ...current, pinned: true };
      }
      seen.add(tab.key);
      continue;
    }
    seen.add(tab.key);
    out.push(tab);
  }
  return trimToCap(out);
}

/** Pure read used on durable-mode reloads — no migration side effects. */
function readTabs(): AppTab[] {
  return clampTabs(readTabsRaw());
}

/**
 * Boot-only load: clamp, drop durable orphans when session-scoped, and rewrite
 * when cleaning / the cap dropped rows. Must not run on every `update()` reload.
 */
function bootTabs(): AppTab[] {
  const next = readTabs();
  try {
    if (isClearTabsOnQuit()) removeStorageValue(KEY);
    const serialized = JSON.stringify(next);
    const storage = isClearTabsOnQuit() ? sessionStore() : globalThis.localStorage;
    const current = storage?.getItem(KEY) ?? null;
    if (current != null && current !== serialized) writeTabsRaw(next);
  } catch {
    // persistence failures should not block boot
  }
  return next;
}

const store: SyncStore<AppTab[]> = createSyncStoreCore(bootTabs, writeTabsRaw, {
  // Session-backed lists are per browser-tab — keep memory on update so a peer
  // clearing the durable key (or an empty session read) cannot wipe the strip.
  // Durable mode still reloads from localStorage before each update.
  reload: (): AppTab[] => (isClearTabsOnQuit() ? store.get() : readTabs()),
});

export const appTabsStore = store;

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    // Ignore localStorage peer traffic while this window is session-scoped; a
    // reset of this tab's own session copy (account sign-out) still applies.
    const sessionScoped = isClearTabsOnQuit();
    if (sessionScoped) {
      if (event.key !== KEY || !event.storageArea || event.storageArea !== sessionStore()) return;
    } else if (event.storageArea && event.storageArea !== localStorage) {
      return;
    }
    try {
      const next = readTabs();
      if (JSON.stringify(store.get()) === JSON.stringify(next)) return;
      store.set(next);
    } catch {
      // ignore corrupt / transient reload failures
    }
  });

  // Peer flipped the preference via storage — move this window's strip onto the
  // active backend. Local setClearTabsOnQuit already rebinds; this covers peers.
  let lastClearOnQuit = isClearTabsOnQuit();
  appTabsClearOnQuitStore.subscribe(() => {
    const next = isClearTabsOnQuit();
    if (next === lastClearOnQuit) return;
    lastClearOnQuit = next;
    rebindAppTabsPersistence();
  });
}

/** Least-recently-used unpinned tab, excluding `protectedKey`. */
function evictionCandidate(tabs: AppTab[], protectedKey: string): AppTab | null {
  let candidate: AppTab | null = null;
  for (const tab of tabs) {
    if (tab.pinned || tab.key === protectedKey) continue;
    if (!candidate || tab.usedAt < candidate.usedAt) candidate = tab;
  }
  return candidate;
}

/**
 * Already the open tab, at the URL it is open at. Strictly newest, because a
 * tie leaves another tab able to win eviction, so the stamp still needs a bump.
 */
function isSettled(tabs: AppTab[], key: string, url: string): boolean {
  const existing = tabs.find((tab) => tab.key === key);
  if (!existing || existing.url !== url) return false;
  if (tabs.some((tab) => tab.key !== key && sharesTabSlot(tab.key, key))) return false;
  return tabs.every((tab) => tab.key === key || tab.usedAt < existing.usedAt);
}

/**
 * Record that the app is showing `url`: opens a tab for it, or refreshes the
 * URL of the tab that already owns it. No-op for surfaces without a tab.
 */
export function touchUrl(url: string, now: number = Date.now()): void {
  const clean = sanitizeTabUrl(url.trim());
  const key = tabKeyForUrl(clean);
  if (!key) return;
  // Every URL write in the app reaches here, most of them re-announcing the tab
  // already on screen. `store.update` reloads from storage and would hand
  // subscribers a fresh array even for a no-op, so settle it before going in.
  // A dead studio tab still to sweep is not settled, whatever the strip's shape.
  const current = store.get();
  if (isSettled(current, key, clean) && pruneDeadStudioTabs(current, key) === current) return;
  store.update((stored) => {
    const prev = pruneDeadStudioTabs(stored, key);
    const existing = prev.find((tab) => sharesTabSlot(tab.key, key));
    if (existing) {
      if (isSettled(prev, key, clean)) return prev;
      const matching = prev.filter((tab) => sharesTabSlot(tab.key, key));
      const exact = matching.find((tab) => tab.key === key);
      const merged: AppTab = {
        ...(exact ?? existing),
        key,
        url: clean,
        pinned: matching.some((tab) => tab.pinned),
        usedAt: now,
      };
      let inserted = false;
      return prev.flatMap((tab) => {
        if (!sharesTabSlot(tab.key, key)) return [tab];
        if (inserted) return [];
        inserted = true;
        return [merged];
      });
    }
    const opened: AppTab = {
      key,
      url: clean,
      title: fallbackTitleForUrl(clean),
      pinned: false,
      usedAt: now,
    };
    const next = [...prev, opened];
    if (next.length <= MAX_TABS) return next;
    const evicted = evictionCandidate(next, key);
    // Every other tab pinned: honour the pins and let the list run over the cap.
    if (!evicted) return next;
    return next.filter((tab) => tab.key !== evicted.key);
  });
}

/** Set the label shown on a tab. Ignored for unknown tabs and blank titles. */
export function setTabTitle(key: string, title: string): void {
  const clean = title.trim();
  if (!clean) return;
  // Settled before going in, like `touchUrl`: the header publishes a title on
  // almost every navigation, usually one the tab already has, and `update`
  // re-reads the list from storage and hands every strip subscriber a fresh
  // array even when nothing changes.
  const current = store.get().find((tab) => tab.key === key);
  if (!current || current.title === clean) return;
  store.update((prev) => {
    const existing = prev.find((tab) => tab.key === key);
    if (!existing || existing.title === clean) return prev;
    return prev.map((tab) => (tab.key === key ? { ...tab, title: clean } : tab));
  });
}

export function closeTab(key: string): void {
  store.update((prev) => {
    if (!prev.some((tab) => tab.key === key)) return prev;
    return prev.filter((tab) => tab.key !== key);
  });
}

/** Close several tabs at once; pinned tabs survive, as they do every bulk close. */
export function closeTabs(keys: readonly string[]): void {
  const closing = new Set(keys);
  store.update((prev) => {
    const next = prev.filter((tab) => tab.pinned || !closing.has(tab.key));
    return next.length === prev.length ? prev : next;
  });
}

export function closeOtherTabs(key: string): void {
  store.update((prev) => {
    const next = prev.filter((tab) => tab.key === key || tab.pinned);
    return next.length === prev.length ? prev : next;
  });
}

export function closeTabsToRight(key: string): void {
  store.update((prev) => {
    const index = prev.findIndex((tab) => tab.key === key);
    if (index < 0) return prev;
    const next = prev.filter((tab, i) => i <= index || tab.pinned);
    return next.length === prev.length ? prev : next;
  });
}

/** Apply a reordered key list; unknown or missing keys leave the order untouched. */
export function reorderTabs(keys: string[]): void {
  store.update((prev) => {
    if (keys.length !== prev.length) return prev;
    const byKey = new Map(prev.map((tab) => [tab.key, tab]));
    const next: AppTab[] = [];
    for (const key of keys) {
      const tab = byKey.get(key);
      if (!tab) return prev;
      next.push(tab);
    }
    return next.every((tab, i) => tab === prev[i]) ? prev : next;
  });
}

export function setTabPinned(key: string, pinned: boolean): void {
  store.update((prev) => {
    const existing = prev.find((tab) => tab.key === key);
    if (!existing || existing.pinned === pinned) return prev;
    return prev.map((tab) => (tab.key === key ? { ...tab, pinned } : tab));
  });
}

/**
 * Which tab should take over when `key` closes: the tab to its right, else the
 * one to its left. Null when nothing is left to show.
 */
export function neighborTabAfterClose(tabs: AppTab[], key: string): AppTab | null {
  const index = tabs.findIndex((tab) => tab.key === key);
  if (index < 0) return null;
  return tabs[index + 1] ?? tabs[index - 1] ?? null;
}

/**
 * Which tab takes over once every tab in `keys` closes: the nearest survivor to
 * the right of `from`, else the nearest to its left. Null when none is left.
 */
export function neighborTabAfterCloseMany(
  tabs: AppTab[],
  keys: ReadonlySet<string>,
  from: string,
): AppTab | null {
  const index = tabs.findIndex((tab) => tab.key === from);
  if (index < 0) return null;
  const survives = (tab: AppTab | undefined): tab is AppTab =>
    !!tab && (tab.pinned || !keys.has(tab.key));
  for (let i = index + 1; i < tabs.length; i += 1) {
    if (survives(tabs[i])) return tabs[i] as AppTab;
  }
  for (let i = index - 1; i >= 0; i -= 1) {
    if (survives(tabs[i])) return tabs[i] as AppTab;
  }
  return null;
}

/**
 * Move the in-memory strip onto the active backend after the clear-on-quit
 * preference flips, and drop the inactive copy so it cannot resurrect later.
 */
function rebindAppTabsPersistence(): void {
  writeTabsRaw(store.get());
}

/** Toggle clear-on-quit and immediately rebind the open-tab list. */
export function setClearTabsOnQuit(enabled: boolean): void {
  if (isClearTabsOnQuit() === enabled) return;
  setClearTabsOnQuitPreference(enabled);
  rebindAppTabsPersistence();
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetAppTabsForTests(): void {
  store.set(bootTabs());
}
