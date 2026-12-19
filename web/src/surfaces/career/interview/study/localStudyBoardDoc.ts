import * as Y from 'yjs';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../board/localIdeaBoardDoc';
import {
  boardLocalOwner,
  onBoardLocalOwnerChange,
  ownedStorageKey,
} from '../board/boardLocalOwner';
import { readStudyBoard, type StudyBoardSnapshot } from './studyBoardDocument';

/** A guest's desk; an account's is this key tagged with its id (`boardLocalOwner`). */
export const LOCAL_STUDY_BOARD_STORAGE_KEY = 'linear-pad:study-board:solo';

let localDocInstance: Y.Doc | null = null;
/** Where the desk in memory came from and saves to: its owner's key, fixed when it loaded. */
let localDocKey: string | null = null;
/** Whose desk is in memory (`boardLocalOwner` when it loaded). */
let localDocOwner: string | null = null;
let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null;
/** Another tab's save folded in here: saved again, never on this tab's undo stack. */
const OTHER_TAB_ORIGIN = Symbol('study-board-other-tab');
let onOtherTabSave: ((event: StorageEvent) => void) | null = null;
let flushListening = false;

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

export const LOCAL_STUDY_BOARD_SAVE_EVENT = 'linear-pad:local-study-board-save';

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

function scheduleSave(doc: Y.Doc, key: string): void {
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    persistLocalDoc(doc, key);
  }, 400);
}

function flushPendingSave(): void {
  if (!saveDebounceTimer || !localDocInstance || !localDocKey) return;
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = null;
  persistLocalDoc(localDocInstance, localDocKey);
}

function listenForPageExit(): void {
  if (flushListening || typeof window === 'undefined') return;
  flushListening = true;
  window.addEventListener('pagehide', flushPendingSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingSave();
  });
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

/**
 * The device-local Shared Desk, used until a room document has synced: the
 * signed-in account's own (a desk another account left in memory is saved
 * where it was and dropped).
 */
export function getLocalStudyBoardDoc(): Y.Doc {
  const owner = boardLocalOwner();
  if (localDocInstance && localDocOwner === owner) return localDocInstance;
  // Saved where it came from first, so an account adopting it gets the last edits.
  if (localDocInstance) releaseLocalStudyBoard();
  const key = ownedStorageKey(LOCAL_STUDY_BOARD_STORAGE_KEY);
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
}

/**
 * Copy the local Shared Desk into an empty room. A room that already has study
 * content keeps it; this never overwrites a group that started without us.
 */
export function exportLocalStudyBoardToRemote(remoteDoc: Y.Doc): boolean {
  if (studyBoardHasContent(readStudyBoard(remoteDoc))) return false;
  // Only the signed-in account's own desk seeds its room: never one another
  // account (or a guest before it) left in this browser's memory.
  if (!localDocInstance || localDocOwner !== boardLocalOwner()) {
    if (localDocInstance) releaseLocalStudyBoard();
    if (!hasSavedLocalStudyBoard(ownedStorageKey(LOCAL_STUDY_BOARD_STORAGE_KEY))) return false;
    getLocalStudyBoardDoc();
  }
  if (!localDocInstance || !studyBoardHasContent(readStudyBoard(localDocInstance))) return false;
  try {
    Y.applyUpdate(remoteDoc, Y.encodeStateAsUpdate(localDocInstance));
    return studyBoardHasContent(readStudyBoard(remoteDoc));
  } catch (err) {
    console.error('Failed to export the solo study board to the room:', err);
    return false;
  }
}

/** Stop following another tab's saves and drop the desk in memory (storage stays). */
function dropLocalDoc(): void {
  if (onOtherTabSave && typeof window !== 'undefined')
    window.removeEventListener('storage', onOtherTabSave);
  onOtherTabSave = null;
  if (localDocInstance) {
    // A destroyed document saves nothing more: edits that still reach it
    // (a desk not yet re-rendered) never land under its owner's key.
    localDocInstance.destroy();
    localDocInstance = null;
  }
  localDocKey = null;
  localDocOwner = null;
}

/** Put the desk away: its pending save lands under its own owner's key, then it leaves memory. */
function releaseLocalStudyBoard(): void {
  flushPendingSave();
  dropLocalDoc();
}

/** Drop the in-memory desk and its saved copy. Tests use this between cases. */
export function resetLocalStudyBoard(): void {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(localDocKey ?? ownedStorageKey(LOCAL_STUDY_BOARD_STORAGE_KEY));
    } catch {
      // Ignore a locked browser store.
    }
  }
  dropLocalDoc();
}

// Another account (or a guest after one): the last owner's desk leaves memory.
onBoardLocalOwnerChange(() => {
  if (!localDocInstance || localDocOwner === boardLocalOwner()) return false;
  releaseLocalStudyBoard();
  return true;
});
