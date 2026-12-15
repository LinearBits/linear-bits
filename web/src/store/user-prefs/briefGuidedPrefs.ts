import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createKeyedStore } from '@/store/createKeyedStore';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { usePersonalizedStore } from './personalizationScope';

const MODE_KEY = STORAGE_KEYS.BRIEF_GUIDED_MODE;
const HINT_KEY = STORAGE_KEYS.BRIEF_GUIDED_HINT_SEEN;
const MAX_UNDO = 40;
const MAX_CACHED_ITEMS = 64;

function loadMode(): boolean {
  return readStorageJson(MODE_KEY, true, (v): v is boolean => typeof v === 'boolean');
}

function loadHintSeen(): boolean {
  return readStorageJson(HINT_KEY, false, (v): v is boolean => typeof v === 'boolean');
}

const modeStore = createSyncStore<boolean>(MODE_KEY, loadMode);
const temporaryMode = createMemoryStore(true);
const hintSeenStore = createSyncStore<boolean>(HINT_KEY, loadHintSeen);

export function useBriefGuidedMode(): [boolean, (next: boolean) => void] {
  const [enabled, target] = usePersonalizedStore(modeStore, temporaryMode);
  const set = useCallback(
    (next: boolean) => {
      target.set(next === true);
    },
    [target],
  );
  return [enabled, set];
}

/** One-time first-enable Guided hint; true once the learner has dismissed it. */
export function useBriefGuidedHintSeen(): [boolean, () => void] {
  const seen = hintSeenStore.use();
  const dismiss = useCallback(() => {
    hintSeenStore.set(true);
  }, []);
  return [seen, dismiss];
}

/** Reset Guided prefs stores after localStorage.clear() in tests. */
export function resetBriefGuidedPrefsForTests(): void {
  modeStore.set(true);
  temporaryMode.set(true);
  hintSeenStore.set(false);
  marksStore.clear();
  undoStacks.clear();
  undoVersion += 1;
  for (const listener of undoListeners) listener();
}

interface MarksState {
  /** Circled word keys (`pointIndex:wordIndex`). */
  keys: string[];
  /** True once the learner has manually edited or cleared marks for this item. */
  touched: boolean;
}

/** Snapshot of a mark key before a learner toggle — used to restore on undo. */
interface UndoEntry {
  key: string;
  wasPresent: boolean;
}

function isMarksState(v: unknown): v is MarksState {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    Array.isArray(o.keys) &&
    o.keys.every((x) => typeof x === 'string') &&
    typeof o.touched === 'boolean'
  );
}

function loadMarksState(itemId: string): MarksState {
  if (!itemId) return { keys: [], touched: false };
  const key = STORAGE_KEYS.BRIEF_GUIDED_MARKS(itemId);
  return (
    readStorageJson(key, null as MarksState | null, isMarksState) ?? { keys: [], touched: false }
  );
}

function saveMarksState(itemId: string, state: MarksState): void {
  if (!itemId) return;
  writeStorageJson(STORAGE_KEYS.BRIEF_GUIDED_MARKS(itemId), state);
}

const marksStore = createKeyedStore<MarksState>({ notify: 'sync', maxEntries: MAX_CACHED_ITEMS });
const EMPTY_MARKS: MarksState = { keys: [], touched: false };

/** Session-only undo stacks (not persisted). */
const undoStacks = new Map<string, UndoEntry[]>();
const undoListeners = new Set<() => void>();
let undoVersion = 0;

function notifyUndo(): void {
  undoVersion += 1;
  for (const listener of undoListeners) listener();
}

// Sign-out sweeps the marks from storage, but this cache would keep painting
// the departed account's circles (and re-save them on the next toggle).
onAccountStateCleared(() => {
  marksStore.clear();
  undoStacks.clear();
  notifyUndo();
});

function pushUndo(itemId: string, entry: UndoEntry): void {
  if (!itemId) return;
  const stack = undoStacks.get(itemId) ?? [];
  stack.push(entry);
  if (stack.length > MAX_UNDO) stack.splice(0, stack.length - MAX_UNDO);
  undoStacks.delete(itemId);
  undoStacks.set(itemId, stack);
  if (undoStacks.size > MAX_CACHED_ITEMS) {
    const oldest = undoStacks.keys().next().value;
    if (oldest !== undefined) undoStacks.delete(oldest);
  }
  notifyUndo();
}

function clearUndo(itemId: string): void {
  if (!itemId || !undoStacks.has(itemId)) return;
  undoStacks.delete(itemId);
  notifyUndo();
}

function getUndoDepth(itemId: string): number {
  return undoStacks.get(itemId)?.length ?? 0;
}

function getMarksState(itemId: string): MarksState {
  if (!itemId) return EMPTY_MARKS;
  const cached = marksStore.get(itemId);
  if (cached) return cached;
  // Seed, don't set: this runs inside useSyncExternalStore's getSnapshot.
  const loaded = loadMarksState(itemId);
  marksStore.seed(itemId, loaded);
  return loaded;
}

function setMarksState(itemId: string, state: MarksState): void {
  if (!itemId) return;
  saveMarksState(itemId, state);
  marksStore.set(itemId, state);
}

function subscribeUndo(listener: () => void): () => void {
  undoListeners.add(listener);
  return () => {
    undoListeners.delete(listener);
  };
}

export function useBriefGuidedMarks(itemId: string): {
  marks: ReadonlySet<string>;
  touched: boolean;
  canUndo: boolean;
  toggleMark: (key: string) => void;
  undoLastMark: () => void;
  seedMarks: (keys: string[]) => void;
  clearMarks: () => void;
} {
  const subscribeMarks = useCallback(
    (listener: () => void) => (itemId ? marksStore.subscribe(itemId, listener) : () => {}),
    [itemId],
  );
  const state = useSyncExternalStore(
    subscribeMarks,
    () => getMarksState(itemId),
    () => EMPTY_MARKS,
  );
  const undoDepth = useSyncExternalStore(
    subscribeUndo,
    () => {
      void undoVersion;
      return itemId ? getUndoDepth(itemId) : 0;
    },
    () => (itemId ? getUndoDepth(itemId) : 0),
  );
  const canUndo = undoDepth > 0;
  const [, dismissHint] = useBriefGuidedHintSeen();

  const marks = useMemo(() => new Set(state.keys), [state.keys]);

  const toggleMark = useCallback(
    (key: string) => {
      if (!itemId) return;
      const current = getMarksState(itemId);
      const wasPresent = current.keys.includes(key);
      const next = new Set(current.keys);
      if (wasPresent) next.delete(key);
      else next.add(key);
      pushUndo(itemId, { key, wasPresent });
      setMarksState(itemId, { keys: [...next], touched: true });
      // First learner edit dismisses the one-time Guide tip.
      dismissHint();
    },
    [dismissHint, itemId],
  );

  const undoLastMark = useCallback(() => {
    if (!itemId) return;
    const stack = undoStacks.get(itemId);
    const entry = stack?.pop();
    if (!entry) return;
    if (stack && stack.length === 0) undoStacks.delete(itemId);
    const current = getMarksState(itemId);
    const next = new Set(current.keys);
    if (entry.wasPresent) next.add(entry.key);
    else next.delete(entry.key);
    setMarksState(itemId, { keys: [...next], touched: true });
    notifyUndo();
  }, [itemId]);

  const seedMarks = useCallback(
    (keys: string[]) => {
      if (!itemId || keys.length === 0) return;
      const current = getMarksState(itemId);
      if (current.touched) return;
      const deduped = [...new Set(keys)];
      if (
        current.keys.length === deduped.length &&
        current.keys.every((k, i) => k === deduped[i])
      ) {
        return;
      }
      clearUndo(itemId);
      setMarksState(itemId, { keys: deduped, touched: false });
    },
    [itemId],
  );

  const clearMarks = useCallback(() => {
    if (!itemId) return;
    // Reset touched so the next Guide pass can re-seed important words.
    clearUndo(itemId);
    setMarksState(itemId, { keys: [], touched: false });
    dismissHint();
  }, [dismissHint, itemId]);

  return useMemo(
    () => ({
      marks,
      touched: state.touched,
      canUndo,
      toggleMark,
      undoLastMark,
      seedMarks,
      clearMarks,
    }),
    [marks, state.touched, canUndo, toggleMark, undoLastMark, seedMarks, clearMarks],
  );
}
