import { ideaBoardMaps, removeInterviewCardsFromBoard } from './ideaBoardDocument';
import * as Y from 'yjs';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { adoptSoloThreads, type CommentAuthor } from './ideaBoardComments';
import { boardLocalOwner, onBoardLocalOwnerChange, ownedStorageKey } from './boardLocalOwner';

/** A guest's solo board; an account's is this key tagged with its id (`boardLocalOwner`). */
export const LOCAL_IDEA_BOARD_STORAGE_KEY = 'linear-pad:idea-board:solo';
const OTHER_TAB_ORIGIN = Symbol('idea-board-other-tab');
export const LOCAL_IDEA_BOARD_SAVE_EVENT = 'linear-pad:solo-board-save';

type NativeBase64 = { toBase64?: (this: Uint8Array) => string };
const nativeFromBase64 = (Uint8Array as unknown as { fromBase64?: (value: string) => Uint8Array })
  .fromBase64;
const BASE64_CHUNK = 0x8000;

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const native = (Uint8Array.prototype as NativeBase64).toBase64;
  if (native) return native.call(bytes);
  if (typeof btoa === 'undefined') return Buffer.from(bytes).toString('base64');
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += BASE64_CHUNK) {
    binary += String.fromCharCode.apply(
      null,
      bytes.subarray(i, i + BASE64_CHUNK) as unknown as number[],
    );
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  if (nativeFromBase64) return nativeFromBase64(base64);
  if (typeof atob !== 'undefined') {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

function hasSavedLocalIdeaBoard(key: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const saved = localStorage.getItem(key);
    return !!saved && saved.length > 0;
  } catch {
    return false;
  }
}

interface LocalIdeaBoardStore {
  getDoc: () => Y.Doc;
  exportToRemote: (
    remoteDoc: Y.Doc,
    prepare?: (copy: Y.Doc) => void,
    author?: CommentAuthor | null,
  ) => boolean;
  trackRoomBoard: (remoteDoc: Y.Doc) => () => void;
  isLiveRoomCopy: (doc: Y.Doc) => boolean;
  setRoomBoardSnapshot: (doc: Y.Doc) => void;
  getRoomBoardSnapshot: () => Y.Doc | null;
  subscribeRoomBoardSnapshot: (listener: () => void) => () => void;
  clearRoomBoardSnapshot: () => void;
  reset: () => void;
}

const LOCAL_IDEA_BOARD_TOKEN = createRuntimeToken<LocalIdeaBoardStore>(
  'career/local-idea-board-doc',
);

function createLocalIdeaBoardStore(runtime: AppRuntime): LocalIdeaBoardStore {
  let localDocInstance: Y.Doc | null = null;
  let localDocKey: string | null = null;
  let localDocOwner: string | null = null;
  let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let onOtherTabSave: ((event: StorageEvent) => void) | null = null;
  let lastSaveError: string | null = null;
  let flushListening = false;
  let roomSnapshot: Y.Doc | null = null;
  let roomSnapshotOwner: string | null = null;
  const snapshotListeners = new Set<() => void>();
  const liveRoomCopies = new WeakSet<Y.Doc>();

  const reportSave = (error: string | null) => {
    if (error === lastSaveError) return;
    lastSaveError = error;
    if (typeof window !== 'undefined')
      window.dispatchEvent(new CustomEvent(LOCAL_IDEA_BOARD_SAVE_EVENT, { detail: error }));
  };

  const persistLocalDoc = (doc: Y.Doc, key: string) => {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, uint8ArrayToBase64(Y.encodeStateAsUpdate(doc)));
      reportSave(null);
    } catch (err) {
      console.error('Failed to persist solo idea board to localStorage:', err);
      reportSave('This board is too large to save in this browser — remove images or open a room');
    }
  };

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

  const setRoomSnapshot = (next: Y.Doc | null) => {
    if (roomSnapshot === next) return;
    roomSnapshot?.destroy();
    roomSnapshot = next;
    roomSnapshotOwner = next ? boardLocalOwner() : null;
    for (const listener of snapshotListeners) listener();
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
    const key = ownedStorageKey(LOCAL_IDEA_BOARD_STORAGE_KEY, runtime);
    const doc = new Y.Doc();
    localDocInstance = doc;
    localDocKey = key;
    localDocOwner = owner;
    if (typeof localStorage !== 'undefined') {
      try {
        const saved = localStorage.getItem(key);
        if (saved) {
          Y.applyUpdate(doc, base64ToUint8Array(saved));
          removeInterviewCardsFromBoard(doc);
        }
      } catch (err) {
        console.warn('Failed to restore solo idea board from localStorage:', err);
      }
    }
    if (typeof window !== 'undefined') {
      onOtherTabSave = (event: StorageEvent) => {
        if (event.key !== key || !event.newValue || localDocInstance !== doc) return;
        try {
          Y.applyUpdate(doc, base64ToUint8Array(event.newValue), OTHER_TAB_ORIGIN);
        } catch (err) {
          console.warn('Failed to merge the solo idea board from another tab:', err);
        }
      };
      window.addEventListener('storage', onOtherTabSave);
    }
    doc.on('update', () => scheduleSave(doc, key));
    listenForPageExit();
    return doc;
  };

  onBoardLocalOwnerChange(() => {
    const owner = boardLocalOwner();
    let dropped = false;
    if (roomSnapshot && roomSnapshotOwner !== owner) {
      setRoomSnapshot(null);
      dropped = true;
    }
    if (localDocInstance && localDocOwner !== owner) {
      release();
      dropped = true;
    }
    return dropped;
  }, runtime);

  runtime.onAccountReset(() => {
    if (flushListening && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushListening = false;
    }
    setRoomSnapshot(null);
    release();
  });

  return {
    getDoc,
    exportToRemote: (remoteDoc, prepare, author) => {
      if (!localDocInstance || localDocOwner !== boardLocalOwner()) {
        if (localDocInstance) release();
        if (!hasSavedLocalIdeaBoard(ownedStorageKey(LOCAL_IDEA_BOARD_STORAGE_KEY, runtime)))
          return false;
        getDoc();
      }
      if (!localDocInstance) return false;
      const remote = ideaBoardMaps(remoteDoc);
      if (remote.notes.size > 0 || remote.sections.size > 0 || remote.links.size > 0) return false;
      try {
        let update = Y.encodeStateAsUpdate(localDocInstance);
        if (prepare || author) {
          const copy = new Y.Doc();
          Y.applyUpdate(copy, update);
          prepare?.(copy);
          if (author) adoptSoloThreads(copy, author);
          update = Y.encodeStateAsUpdate(copy);
          copy.destroy();
        }
        if (update.byteLength <= 10) return false;
        Y.applyUpdate(remoteDoc, update);
        return true;
      } catch (err) {
        console.error('Failed to export solo idea board to remote room:', err);
        return false;
      }
    },
    trackRoomBoard: (remoteDoc) => {
      const copy = new Y.Doc();
      try {
        Y.applyUpdate(copy, Y.encodeStateAsUpdate(remoteDoc));
      } catch (err) {
        console.error('Failed to copy the room board:', err);
      }
      const onUpdate = (update: Uint8Array) => {
        try {
          Y.applyUpdate(copy, update);
        } catch (err) {
          console.error('Failed to copy the room board:', err);
        }
      };
      remoteDoc.on('update', onUpdate);
      liveRoomCopies.add(copy);
      setRoomSnapshot(copy);
      return () => remoteDoc.off('update', onUpdate);
    },
    isLiveRoomCopy: (doc) => liveRoomCopies.has(doc),
    setRoomBoardSnapshot: (doc) => setRoomSnapshot(doc),
    getRoomBoardSnapshot: () => (roomSnapshotOwner === boardLocalOwner() ? roomSnapshot : null),
    subscribeRoomBoardSnapshot: (listener) => {
      snapshotListeners.add(listener);
      return () => {
        snapshotListeners.delete(listener);
      };
    },
    clearRoomBoardSnapshot: () => setRoomSnapshot(null),
    reset: () => {
      if (saveDebounceTimer) {
        clearTimeout(saveDebounceTimer);
        saveDebounceTimer = null;
      }
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.removeItem(
            localDocKey ?? ownedStorageKey(LOCAL_IDEA_BOARD_STORAGE_KEY, runtime),
          );
        } catch {
          // Ignore
        }
      }
      dropLocalDoc();
    },
  };
}

function storeOf(runtime: AppRuntime): LocalIdeaBoardStore {
  return runtime.get(LOCAL_IDEA_BOARD_TOKEN, createLocalIdeaBoardStore);
}

export function getLocalIdeaBoardDoc(runtime: AppRuntime = currentAppRuntime()): Y.Doc {
  if (runtime) return storeOf(runtime).getDoc();
  const doc = new Y.Doc();
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(ownedStorageKey(LOCAL_IDEA_BOARD_STORAGE_KEY));
      if (saved) {
        Y.applyUpdate(doc, base64ToUint8Array(saved));
        removeInterviewCardsFromBoard(doc);
      }
    } catch {
      // ignore
    }
  }
  return doc;
}

export function exportLocalIdeaBoardToRemote(
  remoteDoc: Y.Doc,
  prepare?: (copy: Y.Doc) => void,
  author?: CommentAuthor | null,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return storeOf(runtime).exportToRemote(remoteDoc, prepare, author);
}

export function trackRoomBoard(
  remoteDoc: Y.Doc,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  return storeOf(runtime).trackRoomBoard(remoteDoc);
}

export function isLiveRoomCopy(doc: Y.Doc, runtime: AppRuntime = currentAppRuntime()): boolean {
  return storeOf(runtime).isLiveRoomCopy(doc);
}

export function setRoomBoardSnapshot(doc: Y.Doc, runtime: AppRuntime = currentAppRuntime()): void {
  storeOf(runtime).setRoomBoardSnapshot(doc);
}

export function getRoomBoardSnapshot(runtime: AppRuntime = currentAppRuntime()): Y.Doc | null {
  return storeOf(runtime).getRoomBoardSnapshot();
}

export function subscribeRoomBoardSnapshot(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  return storeOf(runtime).subscribeRoomBoardSnapshot(listener);
}

export function clearRoomBoardSnapshot(runtime: AppRuntime = currentAppRuntime()): void {
  storeOf(runtime).clearRoomBoardSnapshot();
}

export function resetLocalIdeaBoard(runtime: AppRuntime = currentAppRuntime()): void {
  storeOf(runtime).reset();
}
