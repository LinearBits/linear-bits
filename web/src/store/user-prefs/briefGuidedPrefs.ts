import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createKeyedStore, type KeyedStore } from '@/store/createKeyedStore';
import { createMemoryStore, createSyncStore, type SyncStore } from '@/store/createSyncStore';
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

interface BriefGuidedPrefsState {
  readonly modeStore: SyncStore<boolean>;
  readonly temporaryMode: SyncStore<boolean>;
  readonly hintSeenStore: SyncStore<boolean>;
  readonly marksStore: KeyedStore<MarksState>;
  /** Session-only undo stacks (not persisted). */
  readonly undoStacks: Map<string, UndoEntry[]>;
  readonly undoListeners: Set<() => void>;
  undoVersion: number;
}

const BRIEF_GUIDED_PREFS_TOKEN = createRuntimeToken<BriefGuidedPrefsState>(
  'store/user-prefs/briefGuidedPrefs',
);

function notifyUndo(state: BriefGuidedPrefsState): void {
  state.undoVersion += 1;
  for (const listener of [...state.undoListeners]) listener();
}

function stateOf(runtime: AppRuntime): BriefGuidedPrefsState {
  return runtime.get(BRIEF_GUIDED_PREFS_TOKEN, (rt) => {
    const state: BriefGuidedPrefsState = {
      modeStore: createSyncStore<boolean>(MODE_KEY, loadMode),
      temporaryMode: createMemoryStore(true),
      hintSeenStore: createSyncStore<boolean>(HINT_KEY, loadHintSeen),
      marksStore: createKeyedStore<MarksState>({ notify: 'sync', maxEntries: MAX_CACHED_ITEMS }),
      undoStacks: new Map(),
      undoListeners: new Set(),
      undoVersion: 0,
    };
    const clearMarksCache = () => {
      state.marksStore.clear();
      state.undoStacks.clear();
      notifyUndo(state);
    };
    // Sign-out sweeps the marks from storage, but this cache would keep painting
    // the departed account's circles (and re-save them on the next toggle).
    onAccountDeparture(rt, clearMarksCache);
    onAccountStateCleared(clearMarksCache);
    return state;
  });
}

export function useBriefGuidedMode(): [boolean, (next: boolean) => void] {
  const runtime = useAppRuntime();
  const { modeStore, temporaryMode } = stateOf(runtime);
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
  const runtime = useAppRuntime();
  const { hintSeenStore } = stateOf(runtime);
  const seen = hintSeenStore.use();
  const dismiss = useCallback(() => {
    hintSeenStore.set(true);
  }, [hintSeenStore]);
  return [seen, dismiss];
}

/** Reset Guided prefs stores after localStorage.clear() in tests. */
export function resetBriefGuidedPrefsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  state.modeStore.set(true);
  state.temporaryMode.set(true);
  state.hintSeenStore.set(false);
  state.marksStore.clear();
  state.undoStacks.clear();
  notifyUndo(state);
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

function saveMarksState(itemId: string, marks: MarksState): void {
  if (!itemId) return;
  writeStorageJson(STORAGE_KEYS.BRIEF_GUIDED_MARKS(itemId), marks);
}

const EMPTY_MARKS: MarksState = { keys: [], touched: false };

function pushUndo(state: BriefGuidedPrefsState, itemId: string, entry: UndoEntry): void {
  if (!itemId) return;
  const stack = state.undoStacks.get(itemId) ?? [];
  stack.push(entry);
  if (stack.length > MAX_UNDO) stack.splice(0, stack.length - MAX_UNDO);
  state.undoStacks.delete(itemId);
  state.undoStacks.set(itemId, stack);
  if (state.undoStacks.size > MAX_CACHED_ITEMS) {
    const oldest = state.undoStacks.keys().next().value;
    if (oldest !== undefined) state.undoStacks.delete(oldest);
  }
  notifyUndo(state);
}

function clearUndo(state: BriefGuidedPrefsState, itemId: string): void {
  if (!itemId || !state.undoStacks.has(itemId)) return;
  state.undoStacks.delete(itemId);
  notifyUndo(state);
}

function getUndoDepth(state: BriefGuidedPrefsState, itemId: string): number {
  return state.undoStacks.get(itemId)?.length ?? 0;
}

function getMarksState(state: BriefGuidedPrefsState, itemId: string): MarksState {
  if (!itemId) return EMPTY_MARKS;
  const cached = state.marksStore.get(itemId);
  if (cached) return cached;
  // Seed, don't set: this runs inside useSyncExternalStore's getSnapshot.
  const loaded = loadMarksState(itemId);
  state.marksStore.seed(itemId, loaded);
  return loaded;
}

function setMarksState(state: BriefGuidedPrefsState, itemId: string, marks: MarksState): void {
  if (!itemId) return;
  saveMarksState(itemId, marks);
  state.marksStore.set(itemId, marks);
}

function subscribeUndo(state: BriefGuidedPrefsState, listener: () => void): () => void {
  state.undoListeners.add(listener);
  return () => {
    state.undoListeners.delete(listener);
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
  const runtime = useAppRuntime();
  const prefs = stateOf(runtime);
  const subscribeMarks = useCallback(
    (listener: () => void) => (itemId ? prefs.marksStore.subscribe(itemId, listener) : () => {}),
    [itemId, prefs],
  );
  const readMarks = useCallback(() => getMarksState(prefs, itemId), [itemId, prefs]);
  const state = useSyncExternalStore(subscribeMarks, readMarks, () => EMPTY_MARKS);
  const subscribeUndoRt = useCallback(
    (listener: () => void) => subscribeUndo(prefs, listener),
    [prefs],
  );
  const readUndoDepth = useCallback(() => {
    void prefs.undoVersion;
    return itemId ? getUndoDepth(prefs, itemId) : 0;
  }, [itemId, prefs]);
  const undoDepth = useSyncExternalStore(subscribeUndoRt, readUndoDepth, () =>
    itemId ? getUndoDepth(prefs, itemId) : 0,
  );
  const canUndo = undoDepth > 0;
  const [, dismissHint] = useBriefGuidedHintSeen();

  const marks = useMemo(() => new Set(state.keys), [state.keys]);

  const toggleMark = useCallback(
    (key: string) => {
      if (!itemId) return;
      const current = getMarksState(prefs, itemId);
      const wasPresent = current.keys.includes(key);
      const next = new Set(current.keys);
      if (wasPresent) next.delete(key);
      else next.add(key);
      pushUndo(prefs, itemId, { key, wasPresent });
      setMarksState(prefs, itemId, { keys: [...next], touched: true });
      // First learner edit dismisses the one-time Guide tip.
      dismissHint();
    },
    [dismissHint, itemId, prefs],
  );

  const undoLastMark = useCallback(() => {
    if (!itemId) return;
    const stack = prefs.undoStacks.get(itemId);
    const entry = stack?.pop();
    if (!entry) return;
    if (stack && stack.length === 0) prefs.undoStacks.delete(itemId);
    const current = getMarksState(prefs, itemId);
    const next = new Set(current.keys);
    if (entry.wasPresent) next.add(entry.key);
    else next.delete(entry.key);
    setMarksState(prefs, itemId, { keys: [...next], touched: true });
    notifyUndo(prefs);
  }, [itemId, prefs]);

  const seedMarks = useCallback(
    (keys: string[]) => {
      if (!itemId || keys.length === 0) return;
      const current = getMarksState(prefs, itemId);
      if (current.touched) return;
      const deduped = [...new Set(keys)];
      if (
        current.keys.length === deduped.length &&
        current.keys.every((k, i) => k === deduped[i])
      ) {
        return;
      }
      clearUndo(prefs, itemId);
      setMarksState(prefs, itemId, { keys: deduped, touched: false });
    },
    [itemId, prefs],
  );

  const clearMarks = useCallback(() => {
    if (!itemId) return;
    // Reset touched so the next Guide pass can re-seed important words.
    clearUndo(prefs, itemId);
    setMarksState(prefs, itemId, { keys: [], touched: false });
    dismissHint();
  }, [dismissHint, itemId, prefs]);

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
