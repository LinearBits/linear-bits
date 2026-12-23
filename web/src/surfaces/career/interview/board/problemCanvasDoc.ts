/**
 * Study canvases: one built-in board per learner per problem. Each is its own
 * Yjs document, saved in this browser under the problem's id (and with Pro to
 * the account, see `useProblemCanvasSync`). A study canvas is never deleted.
 * Reset empties it in place, as deletions, so every device that merges it
 * drops the same cards, and the study layout is laid out again.
 */
import * as Y from 'yjs';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  LOCAL_IDEA_BOARD_SAVE_EVENT,
  base64ToUint8Array,
  uint8ArrayToBase64,
} from './localIdeaBoardDoc';

const STORAGE_PREFIX = 'linear-pad:problem-canvas:';
const SAVE_DELAY_MS = 400;
/** The canvas's own facts, kept in the document so every device agrees on them. */
const STATE_MAP = 'problem-canvas-v1';
/** Writes that came from the account copy: saved here, never sent back to the server. */
export const PROBLEM_CANVAS_REMOTE_ORIGIN = Symbol('problem-canvas-remote');

export interface ProblemCanvasState {
  /** When the study layout was laid out (null: never, or reset since). */
  seededAt: number | null;
  resetAt: number | null;
}

/**
 * Whose canvas: the signed-in account's id, else `guest`. Each learner has
 * their own canvas per problem, so two accounts on one browser never see (or
 * sync) each other's.
 */
export type ProblemCanvasOwner = string;

/** The board's private-layer, page and mode keys for one study canvas. */
export function problemCanvasLayerKey(itemId: string, owner: ProblemCanvasOwner): string {
  return `problem:${owner}:${itemId}`;
}

export function problemCanvasStorageKey(itemId: string, owner: ProblemCanvasOwner): string {
  return `${STORAGE_PREFIX}${owner}:${itemId}`;
}

const MAX_CLOSED = 3;
const unsentKey = (key: string) => `${key}:unsent`;

interface ProblemCanvasDocStore {
  docs: Map<string, Y.Doc>;
  docKeys: WeakMap<Y.Doc, string>;
  holds: Map<string, number>;
  closed: Set<string>;
  storageListeners: Map<string, (event: StorageEvent) => void>;
  timers: Map<string, ReturnType<typeof setTimeout>>;
  lastSaveError: string | null;
  listening: boolean;
  getDoc: (itemId: string, owner: ProblemCanvasOwner) => Y.Doc;
  retain: (doc: Y.Doc) => () => void;
  unsent: (doc: Y.Doc) => boolean;
  markSent: (doc: Y.Doc) => void;
  reset: (opts?: { clear?: boolean }) => void;
}

const PROBLEM_CANVAS_DOC_TOKEN = createRuntimeToken<ProblemCanvasDocStore>(
  'career/problem-canvas-docs',
);

function markUnsent(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (localStorage.getItem(unsentKey(key)) !== '1') localStorage.setItem(unsentKey(key), '1');
  } catch {
    // Storage blocked: the next open compares versions instead.
  }
}

function createProblemCanvasDocStore(runtime: AppRuntime): ProblemCanvasDocStore {
  const docs = new Map<string, Y.Doc>();
  const docKeys = new WeakMap<Y.Doc, string>();
  const holds = new Map<string, number>();
  const closed = new Set<string>();
  const storageListeners = new Map<string, (event: StorageEvent) => void>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let lastSaveError: string | null = null;
  let listening = false;

  const reportSave = (error: string | null) => {
    if (error === lastSaveError) return;
    lastSaveError = error;
    if (typeof window !== 'undefined')
      window.dispatchEvent(new CustomEvent(LOCAL_IDEA_BOARD_SAVE_EVENT, { detail: error }));
  };

  const persist = (key: string, doc: Y.Doc) => {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, uint8ArrayToBase64(Y.encodeStateAsUpdate(doc)));
      reportSave(null);
    } catch (err) {
      console.error('Failed to save the study canvas:', err);
      reportSave('This study canvas is too large to save in this browser — remove some images');
    }
  };

  const flushAll = () => {
    for (const [key, timer] of timers) {
      clearTimeout(timer);
      const doc = docs.get(key);
      if (doc) persist(key, doc);
    }
    timers.clear();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flushAll();
  };

  const listenForPageExit = () => {
    if (listening || typeof window === 'undefined') return;
    listening = true;
    window.addEventListener('pagehide', flushAll);
    document.addEventListener('visibilitychange', onVisibilityChange);
  };

  const closeProblemCanvasDoc = (key: string) => {
    const doc = docs.get(key);
    const timer = timers.get(key);
    if (timer !== undefined) {
      clearTimeout(timer);
      timers.delete(key);
      if (doc) persist(key, doc);
    }
    const onStorage = storageListeners.get(key);
    if (onStorage && typeof window !== 'undefined')
      window.removeEventListener('storage', onStorage);
    storageListeners.delete(key);
    docs.delete(key);
    doc?.destroy();
  };

  const reset = ({ clear = false }: { clear?: boolean } = {}) => {
    for (const [key, doc] of docs) {
      clearTimeout(timers.get(key));
      if (clear && typeof localStorage !== 'undefined') localStorage.removeItem(key);
      doc.destroy();
    }
    if (typeof window !== 'undefined')
      for (const onStorage of storageListeners.values())
        window.removeEventListener('storage', onStorage);
    docs.clear();
    timers.clear();
    holds.clear();
    closed.clear();
    storageListeners.clear();
    lastSaveError = null;
  };

  runtime.onAccountReset(() => {
    flushAll();
    // A guest session created under an open canvas also lands here: a canvas on
    // screen stays live, or every edit after this would be lost.
    for (const key of [...docs.keys()]) if (!holds.has(key)) closeProblemCanvasDoc(key);
    closed.clear();
    lastSaveError = null;
  });

  return {
    docs,
    docKeys,
    holds,
    closed,
    storageListeners,
    timers,
    lastSaveError,
    listening,
    getDoc: (itemId, owner) => {
      const key = problemCanvasStorageKey(itemId, owner);
      const existing = docs.get(key);
      if (existing) return existing;
      const doc = new Y.Doc();
      docs.set(key, doc);
      if (typeof localStorage !== 'undefined') {
        try {
          const saved = localStorage.getItem(key);
          if (saved) Y.applyUpdate(doc, base64ToUint8Array(saved), PROBLEM_CANVAS_REMOTE_ORIGIN);
        } catch (err) {
          console.warn('Failed to restore the study canvas:', err);
        }
      }
      if (typeof window !== 'undefined') {
        const onStorage = (event: StorageEvent) => {
          if (event.key !== key || !event.newValue) return;
          if (docs.get(key) !== doc) return;
          try {
            Y.applyUpdate(doc, base64ToUint8Array(event.newValue), PROBLEM_CANVAS_REMOTE_ORIGIN);
          } catch (err) {
            console.warn('Failed to merge the study canvas from another tab:', err);
          }
        };
        window.addEventListener('storage', onStorage);
        storageListeners.set(key, onStorage);
      }
      docKeys.set(doc, key);
      doc.on('update', (_update: Uint8Array, origin: unknown) => {
        if (origin !== PROBLEM_CANVAS_REMOTE_ORIGIN) markUnsent(key);
        clearTimeout(timers.get(key));
        timers.set(
          key,
          setTimeout(() => {
            timers.delete(key);
            persist(key, doc);
          }, SAVE_DELAY_MS),
        );
      });
      listenForPageExit();
      return doc;
    },
    retain: (doc) => {
      const key = docKeys.get(doc);
      if (!key || docs.get(key) !== doc) return () => undefined;
      holds.set(key, (holds.get(key) ?? 0) + 1);
      closed.delete(key);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const left = (holds.get(key) ?? 1) - 1;
        if (left > 0) {
          holds.set(key, left);
          return;
        }
        holds.delete(key);
        if (docs.get(key) !== doc) return;
        closed.add(key);
        for (const oldest of closed) {
          if (closed.size <= MAX_CLOSED) break;
          closed.delete(oldest);
          closeProblemCanvasDoc(oldest);
        }
      };
    },
    unsent: (doc) => {
      const key = docKeys.get(doc);
      if (!key || typeof localStorage === 'undefined') return false;
      try {
        return localStorage.getItem(unsentKey(key)) === '1';
      } catch {
        return false;
      }
    },
    markSent: (doc) => {
      const key = docKeys.get(doc);
      if (!key || typeof localStorage === 'undefined') return;
      try {
        localStorage.removeItem(unsentKey(key));
      } catch {
        // Storage blocked
      }
    },
    reset,
  };
}

function storeOf(runtime: AppRuntime): ProblemCanvasDocStore {
  return runtime.get(PROBLEM_CANVAS_DOC_TOKEN, createProblemCanvasDocStore);
}

/** Edits on this canvas the account has not taken yet. */
export function problemCanvasUnsent(
  doc: Y.Doc,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return storeOf(runtime).unsent(doc);
}

export function markProblemCanvasSent(doc: Y.Doc, runtime: AppRuntime = currentAppRuntime()): void {
  storeOf(runtime).markSent(doc);
}

/** A learner's study canvas for one problem: loaded from this browser once, then kept in memory. */
export function getProblemCanvasDoc(
  itemId: string,
  owner: ProblemCanvasOwner,
  runtime: AppRuntime = currentAppRuntime(),
): Y.Doc {
  if (runtime) return storeOf(runtime).getDoc(itemId, owner);
  const doc = new Y.Doc();
  if (typeof localStorage !== 'undefined') {
    try {
      const saved = localStorage.getItem(problemCanvasStorageKey(itemId, owner));
      if (saved) Y.applyUpdate(doc, base64ToUint8Array(saved), PROBLEM_CANVAS_REMOTE_ORIGIN);
    } catch {
      // ignore
    }
  }
  return doc;
}

/** Hold a study canvas open while a screen shows it. */
export function retainProblemCanvasDoc(
  doc: Y.Doc,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  return storeOf(runtime).retain(doc);
}

/** The whole canvas as one base64 Yjs update (what the account copy stores). */
export function encodeProblemCanvas(doc: Y.Doc): string {
  return uint8ArrayToBase64(Y.encodeStateAsUpdate(doc));
}

/**
 * Fold the account copy into this browser's canvas. Yjs merges both histories,
 * so cards made offline on either side survive and a reset on either side wins
 * over the cards it removed. False when the copy could not be read.
 */
export function mergeProblemCanvas(doc: Y.Doc, base64: string): boolean {
  if (!base64) return false;
  try {
    Y.applyUpdate(doc, base64ToUint8Array(base64), PROBLEM_CANVAS_REMOTE_ORIGIN);
    return true;
  } catch (err) {
    console.warn('Failed to merge the account copy of the study canvas:', err);
    return false;
  }
}

function stateMap(doc: Y.Doc): Y.Map<unknown> {
  return doc.getMap<unknown>(STATE_MAP);
}

const stamp = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export function problemCanvasState(doc: Y.Doc): ProblemCanvasState {
  const map = stateMap(doc);
  return { seededAt: stamp(map.get('seededAt')), resetAt: stamp(map.get('resetAt')) };
}

export function markProblemCanvasSeeded(doc: Y.Doc, at = Date.now()): void {
  stateMap(doc).set('seededAt', at);
}

/** Run `listener` whenever the canvas's own state changes (laid out, reset, restored). */
export function observeProblemCanvasState(doc: Y.Doc, listener: () => void): () => void {
  const map = stateMap(doc);
  map.observe(listener);
  return () => map.unobserve(listener);
}

/**
 * Empty one top-level type, whatever it holds. Types this document never
 * defined (a room's study brief, say) are read as what they contain.
 */
function emptyRoot(doc: Y.Doc, name: string): void {
  const type = doc.share.get(name);
  if (!type) return;
  if (type instanceof Y.XmlFragment) {
    type.delete(0, type.length);
    return;
  }
  const known =
    type instanceof Y.Map || type instanceof Y.Array || type instanceof Y.Text
      ? type
      : type._start
        ? doc.getArray(name)
        : doc.getMap(name);
  if (known instanceof Y.Map) for (const key of Array.from(known.keys())) known.delete(key);
  else known.delete(0, known.length);
}

function emptyDoc(doc: Y.Doc, keep: (name: string) => boolean = () => false): void {
  for (const name of Array.from(doc.share.keys())) if (!keep(name)) emptyRoot(doc, name);
}

/**
 * Empty the canvas in place: every card, section, link, page, comment and
 * session value goes (and this browser's private cards on it), as one
 * transaction each. The canvas itself stays (it is built in), marked unseeded
 * so the study layout is laid out again.
 */
export function resetProblemCanvas(doc: Y.Doc, at = Date.now(), privateDoc?: Y.Doc | null): void {
  doc.transact(() => {
    emptyDoc(doc, (name) => name === STATE_MAP);
    const state = stateMap(doc);
    state.delete('seededAt');
    state.set('resetAt', at);
  });
  privateDoc?.transact(() => emptyDoc(privateDoc));
}

/** The board's own top-level types: what a canvas keeps from a live room. */
function isBoardRoot(name: string): boolean {
  return name === STATE_MAP || name === 'ideaComments' || name.startsWith('idea-board-');
}

/**
 * After a live room: keep only the board on the canvas. A study room's brief,
 * discussion, agenda and the like were the room's, not this learner's canvas.
 */
export function keepProblemCanvasBoard(doc: Y.Doc): void {
  if (Array.from(doc.share.keys()).every(isBoardRoot)) return;
  doc.transact(() => emptyDoc(doc, isBoardRoot));
}

export interface ProblemCanvasSnapshot {
  shared: Uint8Array;
  private: Uint8Array | null;
}

/** The canvas as it is now, to bring back after a reset. */
export function snapshotProblemCanvas(
  doc: Y.Doc,
  privateDoc?: Y.Doc | null,
): ProblemCanvasSnapshot {
  return {
    shared: Y.encodeStateAsUpdate(doc),
    private: privateDoc ? Y.encodeStateAsUpdate(privateDoc) : null,
  };
}

/** Copy every top-level map of `source` into `target` (new items, same keys). */
function copyMaps(source: Y.Doc, target: Y.Doc): void {
  for (const name of Array.from(source.share.keys())) {
    let from: Y.Map<unknown>;
    let to: Y.Map<unknown>;
    // A root either side already holds as a list or text is not a map: skip it.
    try {
      from = source.getMap<unknown>(name);
      to = target.getMap<unknown>(name);
    } catch {
      continue;
    }
    from.forEach((value, key) => {
      to.set(key, value instanceof Y.AbstractType ? value.clone() : value);
    });
  }
}

/**
 * Bring a snapshot back (undo a reset). Deletions in Yjs are final, so the
 * snapshot's cards are written again as new items under their old ids.
 */
export function restoreProblemCanvas(
  doc: Y.Doc,
  snapshot: ProblemCanvasSnapshot,
  privateDoc?: Y.Doc | null,
): void {
  const restore = (target: Y.Doc, update: Uint8Array) => {
    const source = new Y.Doc();
    try {
      Y.applyUpdate(source, update);
      target.transact(() => {
        emptyDoc(target);
        copyMaps(source, target);
      });
    } finally {
      source.destroy();
    }
  };
  restore(doc, snapshot.shared);
  if (privateDoc && snapshot.private) restore(privateDoc, snapshot.private);
}

/** Write pending saves now and drop the in-memory canvases (tests). */
export function resetProblemCanvasDocs(
  { clear = false }: { clear?: boolean } = {},
  runtime: AppRuntime = currentAppRuntime(),
): void {
  storeOf(runtime).reset({ clear });
}
