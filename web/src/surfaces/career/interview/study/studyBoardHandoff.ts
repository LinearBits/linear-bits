import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

interface StudyBoardHandoffStore {
  pendingTitle: string | null;
  activeTitle: string | null;
  listeners: Set<() => void>;
}

const STUDY_BOARD_HANDOFF_TOKEN = createRuntimeToken<StudyBoardHandoffStore>(
  'career/study-board-handoff',
);

function storeOf(runtime: AppRuntime): StudyBoardHandoffStore {
  return runtime.get(STUDY_BOARD_HANDOFF_TOKEN, (rt) => {
    const store: StudyBoardHandoffStore = {
      pendingTitle: null,
      activeTitle: null,
      listeners: new Set(),
    };
    rt.onAccountReset(() => {
      store.pendingTitle = null;
      store.activeTitle = null;
      store.listeners.forEach((listener) => listener());
    });
    return store;
  });
}

export function requestStudyBoard(title: string, runtime?: AppRuntime): void {
  if (!runtime) return;
  const store = storeOf(runtime);
  store.pendingTitle = title.trim().slice(0, 200) || 'Untitled study board';
  store.activeTitle = store.pendingTitle;
  store.listeners.forEach((listener) => listener());
}

/** The launch bridge can already be mounted when My interviews asks again. */
export function subscribeStudyBoardRequest(listener: () => void, runtime?: AppRuntime): () => void {
  if (!runtime) return () => {};
  const { listeners } = storeOf(runtime);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Forget the requested title once the room reports its own: it only existed
 * to label the chrome before the first sync, and a stale one leaked into the
 * next board opened by search.
 */
export function settleStudyBoardTitle(runtime?: AppRuntime): void {
  if (!runtime) return;
  storeOf(runtime).activeTitle = null;
}

export function takeStudyBoardRequest(runtime?: AppRuntime): string | null {
  if (!runtime) return null;
  const store = storeOf(runtime);
  const title = store.pendingTitle;
  store.pendingTitle = null;
  return title;
}

export function peekStudyBoardRequest(runtime?: AppRuntime): string | null {
  return runtime ? storeOf(runtime).activeTitle : null;
}

export function peekPendingStudyBoardRequest(runtime?: AppRuntime): string | null {
  return runtime ? storeOf(runtime).pendingTitle : null;
}

export function clearStudyBoardRequest(runtime?: AppRuntime): void {
  if (!runtime) return;
  const store = storeOf(runtime);
  store.pendingTitle = null;
  store.activeTitle = null;
}
