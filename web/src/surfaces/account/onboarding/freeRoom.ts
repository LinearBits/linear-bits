/**
 * "Try free room" — the one entry every first-visit CTA shares.
 *
 * The free room is Two Sum: the visitor lands straight on the problem page and
 * the welcome dock (bottom-right, closable) walks them through it. A CTA asks
 * for the dock by leaving a request in storage; the dock takes it when the
 * free room is on screen, so the request survives the lazy route hand-off and
 * never fires on any other problem.
 */
import { pagePath } from '@/lib/navigation/appRoute';
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

/** Two Sum (hash map) — free, Easy, and the problem every landing example uses. */
export const FREE_ROOM_ITEM_ID = 'prep-arrays-two-sum';

/** Plain link target for anchors and crawlers; clicks go through {@link startFreeRoom}. */
export const FREE_ROOM_HREF = `${pagePath('workspace')}?item=${encodeURIComponent(FREE_ROOM_ITEM_ID)}`;

const requestListeners = new Set<() => void>();
let requestInMemory = false;

export function requestWelcomeDock(): void {
  const token = String(Date.now());
  writeStorageText(STORAGE_KEYS.WELCOME_DOCK_REQUEST, token);
  requestInMemory = readStorageText(STORAGE_KEYS.WELCOME_DOCK_REQUEST) !== token;
  for (const listener of [...requestListeners]) listener();
}

/** True once per request: reading it clears it. */
export function takeWelcomeDockRequest(): boolean {
  if (!hasWelcomeDockRequest()) return false;
  requestInMemory = false;
  removeStorageValue(STORAGE_KEYS.WELCOME_DOCK_REQUEST);
  return true;
}

export function hasWelcomeDockRequest(): boolean {
  return requestInMemory || readStorageText(STORAGE_KEYS.WELCOME_DOCK_REQUEST) !== null;
}

export function subscribeWelcomeDockRequest(listener: () => void): () => void {
  requestListeners.add(listener);
  return () => {
    requestListeners.delete(listener);
  };
}

/**
 * Ask for the dock, then open Two Sum by URL. Not `openProblem`: that looks the
 * id up in the live catalog, which the landing has not loaded yet, and a miss
 * silently opens nothing.
 */
export function startFreeRoom(navigate: (href: string) => void): void {
  requestWelcomeDock();
  navigate(FREE_ROOM_HREF);
}
