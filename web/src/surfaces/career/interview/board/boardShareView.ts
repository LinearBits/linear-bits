/**
 * How this screen shows the board while sharing — local to this browser, never
 * published:
 *
 * - `audiencePreview`: render exactly what a guest gets (the shared document
 *   through the room's policy, no local layer), read-only.
 * - `screenSafe`: presenting or screen sharing — hide the private layer,
 *   interviewer cards (scorecards, notes), presenter notes and notifications.
 *   `html[data-board-screen-safe]` is set so CSS and other features (the
 *   presenter's notes, toasts) can step aside; read it with `useScreenShareSafe`.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

export interface BoardShareView {
  audiencePreview: boolean;
  screenSafe: boolean;
}

const SCREEN_SAFE_KEY = 'linear-pad:board-screen-safe';
const SCREEN_SAFE_ATTRIBUTE = 'data-board-screen-safe';

function readScreenSafe(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SCREEN_SAFE_KEY) === '1';
  } catch {
    return false;
  }
}

interface BoardShareViewStore {
  state: BoardShareView;
  listeners: Set<() => void>;
}

const BOARD_SHARE_VIEW_TOKEN = createRuntimeToken<BoardShareViewStore>('career/board-share-view');

function applyAttribute(screenSafe: boolean): void {
  if (typeof document === 'undefined') return;
  document.documentElement.toggleAttribute(SCREEN_SAFE_ATTRIBUTE, screenSafe);
}

function storeOf(runtime: AppRuntime): BoardShareViewStore {
  return runtime.get(BOARD_SHARE_VIEW_TOKEN, (rt) => {
    const initial: BoardShareView = { audiencePreview: false, screenSafe: readScreenSafe() };
    applyAttribute(initial.screenSafe);
    const store: BoardShareViewStore = { state: initial, listeners: new Set() };
    rt.onAccountReset(() => {
      store.state = { audiencePreview: false, screenSafe: false };
      applyAttribute(false);
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

function set(patch: Partial<BoardShareView>, runtime?: AppRuntime): void {
  if (!runtime) {
    if (patch.screenSafe !== undefined) {
      applyAttribute(patch.screenSafe);
      try {
        if (patch.screenSafe) sessionStorage.setItem(SCREEN_SAFE_KEY, '1');
        else sessionStorage.removeItem(SCREEN_SAFE_KEY);
      } catch {
        // Private mode
      }
    }
    return;
  }
  const store = storeOf(runtime);
  const next = { ...store.state, ...patch };
  if (
    next.audiencePreview === store.state.audiencePreview &&
    next.screenSafe === store.state.screenSafe
  )
    return;
  store.state = next;
  applyAttribute(store.state.screenSafe);
  try {
    if (store.state.screenSafe) sessionStorage.setItem(SCREEN_SAFE_KEY, '1');
    else sessionStorage.removeItem(SCREEN_SAFE_KEY);
  } catch {
    // Private mode: the switch still works for this page.
  }
  for (const listener of store.listeners) listener();
}

export function setAudiencePreview(on: boolean, runtime?: AppRuntime): void {
  set({ audiencePreview: on }, runtime);
}

export function setScreenSafe(on: boolean, runtime?: AppRuntime): void {
  set({ screenSafe: on }, runtime);
}

const DEFAULT_SHARE_VIEW: BoardShareView = { audiencePreview: false, screenSafe: false };

export function useBoardShareView(): BoardShareView {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).state, [runtime]);
  return useSyncExternalStore(subscribe, read, () => DEFAULT_SHARE_VIEW);
}
