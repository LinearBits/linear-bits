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
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

/** Two Sum (hash map) — free, Easy, and the problem every landing example uses. */
export const FREE_ROOM_ITEM_ID = 'prep-arrays-two-sum';

/** Plain link target for anchors and crawlers; clicks go through {@link startFreeRoom}. */
export const FREE_ROOM_HREF = `${pagePath('workspace')}?item=${encodeURIComponent(FREE_ROOM_ITEM_ID)}`;
export const FREE_ROOM_TOUR_HREF = `${pagePath('onboarding')}#room`;

export function recallTourHref(result: LandingRecall): string {
  return `${pagePath('onboarding')}?pattern=two-sum&recallResult=${result}`;
}

export type LandingRecall = 'correct' | 'wrong';
type DockRequest = 'direct' | LandingRecall;

interface FreeRoomState {
  requestListeners: Set<() => void>;
  requestInMemory: DockRequest | null;
}

const FREE_ROOM_TOKEN = createRuntimeToken<FreeRoomState>('account/freeRoom');

function freeRoomState(runtime: AppRuntime): FreeRoomState {
  return runtime.get(FREE_ROOM_TOKEN, (rt) => {
    const state: FreeRoomState = {
      requestListeners: new Set(),
      requestInMemory: null,
    };
    onAccountDeparture(rt, () => {
      state.requestInMemory = null;
    });
    return state;
  });
}

export function requestWelcomeDock(runtime: AppRuntime, request: DockRequest = 'direct'): void {
  const state = freeRoomState(runtime);
  writeStorageText(STORAGE_KEYS.WELCOME_DOCK_REQUEST, request);
  state.requestInMemory =
    readStorageText(STORAGE_KEYS.WELCOME_DOCK_REQUEST) === request ? null : request;
  for (const listener of [...state.requestListeners]) listener();
}

export function takeWelcomeDockRequest(runtime: AppRuntime): DockRequest | null {
  const state = freeRoomState(runtime);
  const request = state.requestInMemory ?? readStorageText(STORAGE_KEYS.WELCOME_DOCK_REQUEST);
  if (request === null) return null;
  state.requestInMemory = null;
  removeStorageValue(STORAGE_KEYS.WELCOME_DOCK_REQUEST);
  return request === 'correct' || request === 'wrong' ? request : 'direct';
}

export function hasWelcomeDockRequest(runtime: AppRuntime): boolean {
  return (
    freeRoomState(runtime).requestInMemory !== null ||
    readStorageText(STORAGE_KEYS.WELCOME_DOCK_REQUEST) !== null
  );
}

export function subscribeWelcomeDockRequest(runtime: AppRuntime, listener: () => void): () => void {
  const state = freeRoomState(runtime);
  state.requestListeners.add(listener);
  return () => {
    state.requestListeners.delete(listener);
  };
}

/**
 * Ask for the dock, then open Two Sum by URL. Not `openProblem`: that looks the
 * id up in the live catalog, which the landing has not loaded yet, and a miss
 * silently opens nothing.
 */
export function startFreeRoom(runtime: AppRuntime, navigate: (href: string) => void): void {
  requestWelcomeDock(runtime);
  navigate(FREE_ROOM_HREF);
}
