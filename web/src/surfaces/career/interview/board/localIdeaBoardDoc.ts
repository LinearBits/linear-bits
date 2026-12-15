import { ideaBoardMaps, removeInterviewCardsFromBoard } from './ideaBoardDocument';
import * as Y from 'yjs';
import { adoptSoloThreads, type CommentAuthor } from './ideaBoardComments';
import { boardLocalOwner, onBoardLocalOwnerChange, ownedStorageKey } from './boardLocalOwner';

/** A guest's solo board; an account's is this key tagged with its id (`boardLocalOwner`). */
export const LOCAL_IDEA_BOARD_STORAGE_KEY = 'linear-pad:idea-board:solo';

let localDocInstance: Y.Doc | null = null;
/** Where the board in memory came from and saves to: its owner's key, fixed when it loaded. */
let localDocKey: string | null = null;
/** Whose board is in memory (`boardLocalOwner` when it loaded). */
let localDocOwner: string | null = null;
let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
/** Another tab's save folded in here: saved again, never on this tab's undo stack. */
const OTHER_TAB_ORIGIN = Symbol('idea-board-other-tab');
let onOtherTabSave: ((event: StorageEvent) => void) | null = null;

/** Native base64 (`Uint8Array.prototype.toBase64` / `Uint8Array.fromBase64`) where the browser has it. */
type NativeBase64 = {
  toBase64?: (this: Uint8Array) => string;
};
const nativeFromBase64 = (Uint8Array as unknown as { fromBase64?: (value: string) => Uint8Array })
  .fromBase64;
/** `String.fromCharCode` takes its bytes as arguments, so stay well under the engine's limit. */
const BASE64_CHUNK = 0x8000;

/** Board updates run to megabytes (images), so bytes are converted in chunks, not one at a time. */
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
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

/** Fired on `window` with `detail: string | null` when solo saving fails or recovers. */
export const LOCAL_IDEA_BOARD_SAVE_EVENT = 'linear-pad:solo-board-save';
let lastSaveError: string | null = null;

function reportSave(error: string | null): void {
  if (error === lastSaveError) return;
  lastSaveError = error;
  if (typeof window !== 'undefined')
    window.dispatchEvent(new CustomEvent(LOCAL_IDEA_BOARD_SAVE_EVENT, { detail: error }));
}

function persistLocalDoc(doc: Y.Doc, key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const update = Y.encodeStateAsUpdate(doc);
    const base64 = uint8ArrayToBase64(update);
    localStorage.setItem(key, base64);
    reportSave(null);
  } catch (err) {
    console.error('Failed to persist solo idea board to localStorage:', err);
    // Usually the storage quota (large images): say so instead of losing edits silently.
    reportSave('This board is too large to save in this browser — remove images or open a room');
  }
}

function scheduleSave(doc: Y.Doc, key: string): void {
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    persistLocalDoc(doc, key);
  }, 400);
}

/** Write a pending save now: closing or hiding the tab must not drop the last edits. */
function flushPendingSave(): void {
  if (!saveDebounceTimer || !localDocInstance || !localDocKey) return;
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = null;
  persistLocalDoc(localDocInstance, localDocKey);
}

let flushListening = false;

function listenForPageExit(): void {
  if (flushListening || typeof window === 'undefined') return;
  flushListening = true;
  window.addEventListener('pagehide', flushPendingSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingSave();
  });
}

/**
 * Gets or creates the local persisted Y.Doc used for the solo/offline Idea Board
 * when no collaborative room session is connected: the signed-in account's own
 * (a board another account left in memory is saved where it was and dropped).
 */
export function getLocalIdeaBoardDoc(): Y.Doc {
  const owner = boardLocalOwner();
  if (localDocInstance && localDocOwner === owner) return localDocInstance;
  // Saved where it came from first, so an account adopting it gets the last edits.
  if (localDocInstance) releaseLocalIdeaBoard();
  const key = ownedStorageKey(LOCAL_IDEA_BOARD_STORAGE_KEY);

  const doc = new Y.Doc();
  localDocInstance = doc;
  localDocKey = key;
  localDocOwner = owner;

  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(key);
      if (saved) {
        const update = base64ToUint8Array(saved);
        Y.applyUpdate(doc, update);
        removeInterviewCardsFromBoard(doc);
        // Empty sections are kept: one can hold private-layer cards this doc
        // cannot see, and a frame the learner made is theirs to delete.
      }
    } catch (err) {
      console.warn('Failed to restore solo idea board from localStorage:', err);
    }
  }

  // Another tab saved the board: fold its copy in, so neither tab's next save
  // drops the other's cards (Yjs merges; deletions carry over).
  if (typeof window !== 'undefined') {
    onOtherTabSave = (event: StorageEvent) => {
      if (event.key !== key || !event.newValue) return;
      if (localDocInstance !== doc) return;
      try {
        Y.applyUpdate(doc, base64ToUint8Array(event.newValue), OTHER_TAB_ORIGIN);
      } catch (err) {
        console.warn('Failed to merge the solo idea board from another tab:', err);
      }
    };
    window.addEventListener('storage', onOtherTabSave);
  }

  // Auto-save on every local document update
  doc.on('update', () => {
    scheduleSave(doc, key);
  });
  listenForPageExit();

  return doc;
}

/**
 * Checks whether this owner's solo Idea Board is saved in browser storage.
 */
function hasSavedLocalIdeaBoard(key: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    const saved = localStorage.getItem(key);
    return !!saved && saved.length > 0;
  } catch {
    return false;
  }
}

/**
 * Exports/merges local Idea Board changes into a newly created remote collaborative room doc.
 * Returns true if local data was merged.
 */
export function exportLocalIdeaBoardToRemote(
  remoteDoc: Y.Doc,
  /**
   * Edit a throwaway copy of the solo board before it is sent (keep cards out
   * of the room). Only what is left in the copy reaches the room's document.
   */
  prepare?: (copy: Y.Doc) => void,
  /** The room's host: comments written on the solo board ("You") become theirs. */
  author?: CommentAuthor | null,
): boolean {
  // Only the signed-in account's own solo board seeds its room: never one
  // another account (or a guest before it) left in this browser's memory.
  if (!localDocInstance || localDocOwner !== boardLocalOwner()) {
    if (localDocInstance) releaseLocalIdeaBoard();
    if (!hasSavedLocalIdeaBoard(ownedStorageKey(LOCAL_IDEA_BOARD_STORAGE_KEY))) return false;
    getLocalIdeaBoardDoc();
  }
  if (!localDocInstance) return false;
  // Only seed an empty room board: a room that already has cards keeps them,
  // and private scratch never lands on a board others already use.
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
    // Don't merge an empty document
    if (update.byteLength <= 10) return false;
    Y.applyUpdate(remoteDoc, update);
    return true;
  } catch (err) {
    console.error('Failed to export solo idea board to remote room:', err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// The last room board, kept for the debrief

let roomSnapshot: Y.Doc | null = null;
/** Whose debrief the copy is (`boardLocalOwner` when it was kept). */
let roomSnapshotOwner: string | null = null;
const snapshotListeners = new Set<() => void>();
/** Copies `trackRoomBoard` keeps of the room this tab is in (not a saved board reopened later). */
const liveRoomCopies = new WeakSet<Y.Doc>();

function setRoomSnapshot(next: Y.Doc | null): void {
  if (roomSnapshot === next) return;
  roomSnapshot?.destroy();
  roomSnapshot = next;
  roomSnapshotOwner = next ? boardLocalOwner() : null;
  for (const listener of snapshotListeners) listener();
}

/**
 * Keep an in-memory copy of a room's board while the host is in it. Ending the
 * room drops its live document; the debrief then shows this copy — the
 * candidate's code, the cards added live — while the host's own board (the
 * prep board the next room starts from) never takes in a candidate's work.
 * Returns the unsubscribe; the copy stays until `clearRoomBoardSnapshot`.
 */
export function trackRoomBoard(remoteDoc: Y.Doc): () => void {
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
}

/** Whether `doc` is the copy of the room this tab was just in, so that room's private layer is its own. */
export function isLiveRoomCopy(doc: Y.Doc): boolean {
  return liveRoomCopies.has(doc);
}

/** Show a saved board in the debrief (an ended interview reopened later). */
export function setRoomBoardSnapshot(doc: Y.Doc): void {
  setRoomSnapshot(doc);
}

/** The last room board this host was in (null once the debrief is done). */
export function getRoomBoardSnapshot(): Y.Doc | null {
  // Another account's room is never its debrief.
  return roomSnapshotOwner === boardLocalOwner() ? roomSnapshot : null;
}

export function subscribeRoomBoardSnapshot(listener: () => void): () => void {
  snapshotListeners.add(listener);
  return () => snapshotListeners.delete(listener);
}

export function clearRoomBoardSnapshot(): void {
  setRoomSnapshot(null);
}

/** Stop following another tab's saves and drop the board in memory (storage stays). */
function dropLocalDoc(): void {
  if (onOtherTabSave && typeof window !== 'undefined')
    window.removeEventListener('storage', onOtherTabSave);
  onOtherTabSave = null;
  if (localDocInstance) {
    // A destroyed document saves nothing more: edits that still reach it
    // (a board not yet re-rendered) never land under its owner's key.
    localDocInstance.destroy();
    localDocInstance = null;
  }
  localDocKey = null;
  localDocOwner = null;
}

/**
 * Put the solo board away: its pending save lands under its own owner's key,
 * then it leaves memory. The next `getLocalIdeaBoardDoc` loads the current
 * owner's board.
 */
function releaseLocalIdeaBoard(): void {
  flushPendingSave();
  dropLocalDoc();
}

/**
 * Resets the solo Idea Board to a blank state and clears storage.
 */
export function resetLocalIdeaBoard(): void {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(localDocKey ?? ownedStorageKey(LOCAL_IDEA_BOARD_STORAGE_KEY));
    } catch {
      // Ignore
    }
  }
  dropLocalDoc();
}

// Another account (or a guest after one): the last owner's solo board and the
// room board kept for its debrief leave memory.
onBoardLocalOwnerChange(() => {
  const owner = boardLocalOwner();
  let dropped = false;
  if (roomSnapshot && roomSnapshotOwner !== owner) {
    setRoomSnapshot(null);
    dropped = true;
  }
  if (localDocInstance && localDocOwner !== owner) {
    releaseLocalIdeaBoard();
    dropped = true;
  }
  return dropped;
});
