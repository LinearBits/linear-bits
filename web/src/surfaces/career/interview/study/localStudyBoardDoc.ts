import * as Y from 'yjs';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../board/localIdeaBoardDoc';
import {
  boardLocalOwner,
  onBoardLocalOwnerChange,
  ownedStorageKey,
} from '../board/boardLocalOwner';
import { readStudyBoard, type StudyBoardSnapshot } from './studyBoardDocument';

/** A guest's desk; an account's is this key tagged with its id (`boardLocalOwner`). */
export const LOCAL_STUDY_BOARD_STORAGE_KEY = 'linear-pad:study-board:solo';
const OTHER_TAB_ORIGIN = Symbol('study-board-other-tab');
const LOCAL_STUDY_BOARD_SAVE_EVENT = 'linear-pad:local-study-board-save';

export function studyBoardHasContent(board: StudyBoardSnapshot): boolean {
  return (
    board.brief.trim().length > 0 ||
    board.agenda.length > 0 ||
    board.problems.length > 0 ||
    board.cards.length > 0 ||
    board.posts.length > 0 ||
    board.reactions.length > 0 ||
    board.focusId.length > 0
  );
}

function persistLocalDoc(doc: Y.Doc, key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, uint8ArrayToBase64(Y.encodeStateAsUpdate(doc)));
    window.dispatchEvent(new CustomEvent(LOCAL_STUDY_BOARD_SAVE_EVENT, { detail: null }));
  } catch (err) {
    console.error('Failed to persist the solo study board to localStorage:', err);
    window.dispatchEvent(
      new CustomEvent(LOCAL_STUDY_BOARD_SAVE_EVENT, {
        detail: 'Study board is too large to save in this browser.',
      }),
    );
  }
}

function hasSavedLocalStudyBoard(key: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const saved = localStorage.getItem(key);
    return !!saved && saved.length > 0;
  } catch {
    return false;
  }
}

interface LocalStudyBoardStore {
  getDoc: () => Y.Doc;
  exportToRemote: (remoteDoc: Y.Doc) => boolean;
  reset: () => void;
}

const LOCAL_STUDY_BOARD_TOKEN = createRuntimeToken<LocalStudyBoardStore>(
  'career/local-study-board-doc',
);

function createLocalStudyBoardStore(runtime: AppRuntime): LocalStudyBoardStore {
  let localDocInstance: Y.Doc | null = null;
  let localDocKey: string | null = null;
  let localDocOwner: string | null = null;
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let onOtherTabSave: ((event: StorageEvent) => void) | null = null;
  let flushListening = false;

  const scheduleSave = (doc: Y.Doc, key: string) => {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(() => {
      saveDebounceTimer = null;
      persistLocalDoc(doc, key);
    }, 400);
  };

  const flushPendingSave = () => {
    if (!saveDebounceTimer || !localDocInstance || !localDocKey) return;
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
    persistLocalDoc(localDocInstance, localDocKey);
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flushPendingSave();
  };

  const listenForPageExit = () => {
    if (flushListening || typeof window === 'undefined') return;
    flushListening = true;
    window.addEventListener('pagehide', flushPendingSave);
    document.addEventListener('visibilitychange', onVisibilityChange);
  };

  const dropLocalDoc = () => {
    if (onOtherTabSave && typeof window !== 'undefined')
      window.removeEventListener('storage', onOtherTabSave);
    onOtherTabSave = null;
    if (localDocInstance) {
      localDocInstance.destroy();
      localDocInstance = null;
    }
    localDocKey = null;
    localDocOwner = null;
  };

  const release = () => {
    flushPendingSave();
    dropLocalDoc();
  };

  const getDoc = (): Y.Doc => {
    const owner = boardLocalOwner();
    if (localDocInstance && localDocOwner === owner) return localDocInstance;
    if (localDocInstance) release();
    const key = ownedStorageKey(LOCAL_STUDY_BOARD_STORAGE_KEY, runtime);
    const doc = new Y.Doc();
    localDocInstance = doc;
    localDocKey = key;
    localDocOwner = owner;
    if (typeof localStorage !== 'undefined') {
      try {
        const saved = localStorage.getItem(key);
        if (saved) Y.applyUpdate(doc, base64ToUint8Array(saved));
      } catch (err) {
        console.warn('Failed to restore the solo study board from localStorage:', err);
      }
    }
    if (typeof window !== 'undefined') {
      onOtherTabSave = (event: StorageEvent) => {
        if (event.key !== key || !event.newValue) return;
        if (localDocInstance !== doc) return;
        try {
          Y.applyUpdate(doc, base64ToUint8Array(event.newValue), OTHER_TAB_ORIGIN);
        } catch (err) {
          console.warn('Failed to merge the solo study board from another tab:', err);
        }
      };
      window.addEventListener('storage', onOtherTabSave);
    }
    doc.on('update', () => scheduleSave(doc, key));
    listenForPageExit();
    return doc;
  };

  onBoardLocalOwnerChange(() => {
    if (!localDocInstance || localDocOwner === boardLocalOwner()) return false;
    release();
    return true;
  }, runtime);

  runtime.onAccountReset(() => {
    if (flushListening && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushListening = false;
    }
    release();
  });

  return {
    getDoc,
    exportToRemote: (remoteDoc) => {
      if (studyBoardHasContent(readStudyBoard(remoteDoc))) return false;
      if (!localDocInstance || localDocOwner !== boardLocalOwner()) {
        if (localDocInstance) release();
        if (!hasSavedLocalStudyBoard(ownedStorageKey(LOCAL_STUDY_BOARD_STORAGE_KEY, runtime)))
          return false;
        getDoc();
      }
      if (!localDocInstance || !studyBoardHasContent(readStudyBoard(localDocInstance)))
        return false;
      try {
        Y.applyUpdate(remoteDoc, Y.encodeStateAsUpdate(localDocInstance));
        return studyBoardHasContent(readStudyBoard(remoteDoc));
      } catch (err) {
        console.error('Failed to export the solo study board to the room:', err);
        return false;
      }
    },
    reset: () => {
      if (saveDebounceTimer) {
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = null;
      }
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(
            localDocKey ?? ownedStorageKey(LOCAL_STUDY_BOARD_STORAGE_KEY, runtime),
          );
        } catch {
          // Ignore a locked browser store.
        }
      }
      dropLocalDoc();
    },
  };
}

function storeOf(runtime: AppRuntime): LocalStudyBoardStore {
  return runtime.get(LOCAL_STUDY_BOARD_TOKEN, createLocalStudyBoardStore);
}

/** The device-local Shared Desk, used until a room document has synced. */
export function getLocalStudyBoardDoc(runtime: AppRuntime = currentAppRuntime()): Y.Doc {
  if (runtime) return storeOf(runtime).getDoc();
  const doc = new Y.Doc();
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(ownedStorageKey(LOCAL_STUDY_BOARD_STORAGE_KEY));
      if (saved) Y.applyUpdate(doc, base64ToUint8Array(saved));
    } catch {
      // ignore
    }
  }
  return doc;
}

/** Copy the local Shared Desk into an empty room. */
export function exportLocalStudyBoardToRemote(
  remoteDoc: Y.Doc,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return storeOf(runtime).exportToRemote(remoteDoc);
}

/** Drop the in-memory desk and its saved copy. Tests use this between cases. */
export function resetLocalStudyBoard(runtime: AppRuntime = currentAppRuntime()): void {
  storeOf(runtime).reset();
}
