import { STORAGE_KEYS } from '@/store/storageKeys';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import {
  persistMultiScratchLayout,
  snapshotMultiScratchLayout,
  type PersistedMultiScratchLayout,
} from './layoutPersistence';
import { tryWriteStorageText, writeStorageText } from '@/store/persistence/storage';
import {
  clearItemNote,
  getItemNote,
  isResettingNotes,
  SCRATCH_PAD_ITEM_ID,
  setItemNote,
  subscribeItemNote,
} from '@/store/persistence/notes';
import { blocksJsonFromMarkdown, decodePadNote } from '@/store/persistence/scratchNoteBlocks';
import { isScratchViewId } from '@/store/persistence/scratchViews';
import {
  createDefaultItems,
  DEFAULT_NOTE_ID,
  defaultWidthsForCount,
  GUEST_SCRATCH_SCOPE,
  normalizeScratch,
} from './defaults';
import type { MultiScratchState, ScratchChangeOrigin, ScratchItem } from './types';

const LEGACY_SCRATCH_NOTE_ID = SCRATCH_PAD_ITEM_ID;

export interface MultiScratchRuntime {
  scratchScope: string;
  scratchScopeReady: boolean;
  visitNotes: Map<string, string>;
  migratedOnLoad: boolean;
  state: MultiScratchState;
  persistedScratches: readonly ScratchItem[];
  bootScratchIds: ReadonlySet<string>;
  listeners: Set<() => void>;
  scratchSyncListeners: Set<(origin: ScratchChangeOrigin) => void>;
  scratchChangeOrigin: ScratchChangeOrigin;
  announcedScratches: readonly ScratchItem[];
  persistedLayout: PersistedMultiScratchLayout | null;
  persistTimer: ReturnType<typeof setTimeout> | null;
}

function scopedKey(part: string, scope = multiScratchRuntime.scratchScope): string {
  return STORAGE_KEYS.MULTI_SCRATCH_SCOPED(scope, part);
}

function parseWidths(rawWidths: string | null, colCount: number): number[] {
  const fallback = defaultWidthsForCount(colCount);
  if (!rawWidths) return fallback;
  try {
    const parsedWidths = JSON.parse(rawWidths);
    if (
      Array.isArray(parsedWidths) &&
      parsedWidths.length === colCount &&
      parsedWidths.every((w) => typeof w === 'number' && Number.isFinite(w) && w >= 15 && w <= 85)
    ) {
      return parsedWidths;
    }
  } catch {
    // fallback
  }
  return fallback;
}

function loadState(scope = multiScratchRuntime?.scratchScope ?? GUEST_SCRATCH_SCOPE): {
  state: MultiScratchState;
  migratedOnLoad: boolean;
} {
  let migratedOnLoad = false;
  const markMigrated = () => {
    migratedOnLoad = true;
  };
  const defaults = createDefaultItems();
  const storage = safeLocalStorage();
  if (!storage) {
    return {
      migratedOnLoad,
      state: {
        scratches: defaults,
        activeId: defaults[0]!.id,
        splitId: null,
        columns: [defaults[0]!.id],
        columnWidths: [100],
        studioFocus: false,
      },
    };
  }

  try {
    const raw = storage.getItem(scopedKey('store', scope));
    const active = storage.getItem(scopedKey('active', scope));
    const split = storage.getItem(scopedKey('split', scope));
    const rawCols = storage.getItem(scopedKey('columns', scope));
    const rawWidths = storage.getItem(scopedKey('column-widths', scope));
    const rawFocus = storage.getItem(scopedKey('studio-focus', scope));

    let scratches = defaults;
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const seen = new Set<string>();
      const list = Array.isArray(parsed)
        ? parsed.flatMap((value, index) => {
            const normalized = normalizeScratch(value, markMigrated);
            if (!normalized || seen.has(normalized.id)) return [];
            // A row can never answer to a library view's id; keep its content
            // under an id of its own.
            const item = isScratchViewId(normalized.id)
              ? { ...normalized, id: `scratch-restored-${index}-${normalized.createdAt}` }
              : normalized;
            seen.add(item.id);
            return [item];
          })
        : [];
      if (list.length > 0) scratches = list;
    }

    const scratchIdSet = new Set(scratches.map((s) => s.id));
    const isTab = (id: string) => scratchIdSet.has(id) || isScratchViewId(id);
    const activeId =
      active && isTab(active) ? active : (scratches.find((s) => !s.archived) ?? scratches[0]!).id;
    const splitId = split && isTab(split) && split !== activeId ? split : null;

    let columns: string[] = [activeId];
    if (rawCols) {
      try {
        const parsedCols = JSON.parse(rawCols);
        if (Array.isArray(parsedCols)) {
          const validCols = parsedCols.filter(
            (id): id is string => typeof id === 'string' && isTab(id),
          );
          if (validCols.length > 0) columns = validCols.slice(0, 3);
        }
      } catch {
        // fallback
      }
    } else if (splitId) {
      columns = [activeId, splitId];
    }

    if (columns.length === 0 || !isTab(columns[0]!)) columns = [activeId];

    return {
      migratedOnLoad,
      state: {
        scratches,
        activeId: columns[0]!,
        splitId: columns.length > 1 ? columns[1]! : null,
        columns,
        columnWidths: parseWidths(rawWidths, columns.length),
        studioFocus: rawFocus === 'true',
      },
    };
  } catch {
    // Ignore corrupted state and fall through to defaults.
  }

  return {
    migratedOnLoad,
    state: {
      scratches: defaults,
      activeId: defaults[0]!.id,
      splitId: null,
      columns: [defaults[0]!.id],
      columnWidths: [100],
      studioFocus: false,
    },
  };
}

const initialLoad = loadState(GUEST_SCRATCH_SCOPE);

export const multiScratchRuntime: MultiScratchRuntime = {
  scratchScope: GUEST_SCRATCH_SCOPE,
  scratchScopeReady: false,
  visitNotes: new Map<string, string>(),
  migratedOnLoad: initialLoad.migratedOnLoad,
  state: initialLoad.state,
  persistedScratches: initialLoad.state.scratches,
  bootScratchIds: new Set(initialLoad.state.scratches.map((s) => s.id)),
  listeners: new Set<() => void>(),
  scratchSyncListeners: new Set<(origin: ScratchChangeOrigin) => void>(),
  scratchChangeOrigin: 'local',
  announcedScratches: initialLoad.state.scratches,
  persistedLayout: null,
  persistTimer: null,
};

export function emit(): void {
  for (const listener of multiScratchRuntime.listeners) listener();
  if (multiScratchRuntime.state.scratches === multiScratchRuntime.announcedScratches) return;
  multiScratchRuntime.announcedScratches = multiScratchRuntime.state.scratches;
  for (const listener of multiScratchRuntime.scratchSyncListeners) {
    listener(multiScratchRuntime.scratchChangeOrigin);
  }
}

function emitLoaded(): void {
  multiScratchRuntime.scratchChangeOrigin = 'external';
  try {
    emit();
  } finally {
    multiScratchRuntime.scratchChangeOrigin = 'local';
  }
}

function persistStateImmediate(): void {
  if (multiScratchRuntime.persistTimer !== null) {
    clearTimeout(multiScratchRuntime.persistTimer);
    multiScratchRuntime.persistTimer = null;
  }
  const { state, scratchScope } = multiScratchRuntime;
  multiScratchRuntime.persistedLayout = persistMultiScratchLayout(
    scratchScope,
    state,
    multiScratchRuntime.persistedLayout,
    scopedKey,
  );
  const { scratches } = state;
  if (multiScratchRuntime.migratedOnLoad || scratches !== multiScratchRuntime.persistedScratches) {
    if (tryWriteStorageText(scopedKey('store'), JSON.stringify(scratches))) {
      multiScratchRuntime.persistedScratches = scratches;
      multiScratchRuntime.migratedOnLoad = false;
    }
  }
}

function flushMultiScratchPersistence(): void {
  if (multiScratchRuntime.persistTimer !== null) {
    clearTimeout(multiScratchRuntime.persistTimer);
    multiScratchRuntime.persistTimer = null;
  }
  persistStateImmediate();
}

export function flushPendingMultiScratchPersistence(): void {
  if (
    multiScratchRuntime.migratedOnLoad ||
    multiScratchRuntime.state.scratches !== multiScratchRuntime.persistedScratches
  ) {
    flushMultiScratchPersistence();
  }
}

function persistMigratedLoad(): void {
  if (multiScratchRuntime.migratedOnLoad) persistStateImmediate();
}

export function persistState(immediate = true): void {
  if (immediate) {
    persistStateImmediate();
    return;
  }
  if (multiScratchRuntime.persistTimer !== null) {
    clearTimeout(multiScratchRuntime.persistTimer);
  }
  multiScratchRuntime.persistTimer = setTimeout(() => {
    multiScratchRuntime.persistTimer = null;
    persistStateImmediate();
  }, 250);
}

/**
 * `remote` with this tab's typing still inside the persist debounce laid over it.
 * An edit replaces its scratch object, so any scratch not in `persistedScratches`
 * is newer than every write the other tab could have seen — including the default
 * note it echoes back (with a fresh stamp) from the synced-notes key.
 */
function keepUnflushedScratches(remote: MultiScratchState): MultiScratchState {
  const flushed = new Set(multiScratchRuntime.persistedScratches);
  const unflushed = new Map<string, ScratchItem>();
  for (const scratch of multiScratchRuntime.state.scratches) {
    if (!flushed.has(scratch)) unflushed.set(scratch.id, scratch);
  }
  if (unflushed.size === 0) return remote;
  const scratches = remote.scratches.map((scratch) => {
    const mine = unflushed.get(scratch.id);
    unflushed.delete(scratch.id);
    return mine ?? scratch;
  });
  return { ...remote, scratches: [...scratches, ...unflushed.values()] };
}

export function syncDefaultNoteWithLegacy(body: string): void {
  if (body.trim()) {
    if (typeof setItemNote === 'function') setItemNote(LEGACY_SCRATCH_NOTE_ID, body);
  } else {
    if (typeof clearItemNote === 'function') clearItemNote(LEGACY_SCRATCH_NOTE_ID);
  }
}

let reloadedThisTask = false;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushMultiScratchPersistence);
  window.addEventListener('pagehide', flushMultiScratchPersistence);
  window.addEventListener('storage', (event) => {
    const storeKey = scopedKey('store');
    const activeKey = scopedKey('active');
    const splitKey = scopedKey('split');
    const colsKey = scopedKey('columns');
    const widthsKey = scopedKey('column-widths');
    const focusKey = scopedKey('studio-focus');
    if (
      event.key !== null &&
      event.key !== storeKey &&
      event.key !== activeKey &&
      event.key !== splitKey &&
      event.key !== colsKey &&
      event.key !== widthsKey &&
      event.key !== focusKey
    ) {
      return;
    }
    if (reloadedThisTask) return;
    // Single focus-toggle key update: avoid re-reading and parsing the full scratch store.
    if (event.key === focusKey) {
      const studioFocus = event.newValue === 'true';
      if (multiScratchRuntime.state.studioFocus === studioFocus) return;
      multiScratchRuntime.state = { ...multiScratchRuntime.state, studioFocus };
      multiScratchRuntime.persistedLayout = snapshotMultiScratchLayout(
        multiScratchRuntime.scratchScope,
        multiScratchRuntime.state,
      );
      emitLoaded();
      return;
    }
    reloadedThisTask = true;
    queueMicrotask(() => {
      reloadedThisTask = false;
    });
    const remoteLoad = loadState();
    const pendingTyping =
      multiScratchRuntime.state.scratches !== multiScratchRuntime.persistedScratches &&
      event.key !== null;
    multiScratchRuntime.state = pendingTyping
      ? keepUnflushedScratches(remoteLoad.state)
      : remoteLoad.state;
    multiScratchRuntime.migratedOnLoad = remoteLoad.migratedOnLoad;
    multiScratchRuntime.persistedScratches = remoteLoad.state.scratches;
    multiScratchRuntime.persistedLayout = snapshotMultiScratchLayout(
      multiScratchRuntime.scratchScope,
      remoteLoad.state,
    );
    persistMigratedLoad();
    emitLoaded();
  });
  persistMigratedLoad();
}

if (typeof window !== 'undefined' && typeof subscribeItemNote === 'function') {
  subscribeItemNote(LEGACY_SCRATCH_NOTE_ID, (incoming) => {
    if (typeof isResettingNotes === 'function' && isResettingNotes()) return;
    if (multiScratchRuntime.scratchScope === GUEST_SCRATCH_SCOPE) return;
    const current = multiScratchRuntime.state.scratches.find((s) => s.id === DEFAULT_NOTE_ID);
    if (!current) return;
    const nextBody = incoming ?? '';
    if (!nextBody && !current.content.trim()) return;
    if (current.content !== nextBody) {
      multiScratchRuntime.state = {
        ...multiScratchRuntime.state,
        scratches: multiScratchRuntime.state.scratches.map((s) =>
          s.id === DEFAULT_NOTE_ID ? { ...s, content: nextBody, updatedAt: Date.now() } : s,
        ),
      };
      persistState();
      emit();
    }
  });
}

export function getMultiScratchScope(): string {
  return multiScratchRuntime.scratchScope;
}

export function setMultiScratchScope(accountId: string | null): void {
  const nextScope = accountId ? `account-${accountId}` : GUEST_SCRATCH_SCOPE;
  const wasReady = multiScratchRuntime.scratchScopeReady;
  multiScratchRuntime.scratchScopeReady = true;
  if (multiScratchRuntime.scratchScope === nextScope) {
    if (!wasReady) emit();
    return;
  }
  flushMultiScratchPersistence();
  const early = wasReady
    ? []
    : multiScratchRuntime.state.scratches.filter(
        (s) => !multiScratchRuntime.bootScratchIds.has(s.id),
      );
  if (early.length) {
    const earlyIds = new Set(early.map((s) => s.id));
    writeStorageText(
      scopedKey('store'),
      JSON.stringify(multiScratchRuntime.state.scratches.filter((s) => !earlyIds.has(s.id))),
    );
  }
  multiScratchRuntime.visitNotes.clear();
  multiScratchRuntime.scratchScope = nextScope;
  const nextLoad = loadState(nextScope);
  multiScratchRuntime.state = nextLoad.state;
  multiScratchRuntime.migratedOnLoad = nextLoad.migratedOnLoad;
  multiScratchRuntime.persistedScratches = nextLoad.state.scratches;
  const accountIds = new Set(multiScratchRuntime.state.scratches.map((s) => s.id));
  const carried = early.filter((s) => !accountIds.has(s.id));
  if (carried.length) {
    multiScratchRuntime.state = {
      ...multiScratchRuntime.state,
      scratches: [...multiScratchRuntime.state.scratches, ...carried],
    };
    persistStateImmediate();
  }
  persistMigratedLoad();
  emitLoaded();
}

export function getVisitScratchNote(id: string): string {
  return multiScratchRuntime.visitNotes.get(id) ?? '';
}

export function confirmGuestScratchScope(): boolean {
  if (multiScratchRuntime.scratchScope !== GUEST_SCRATCH_SCOPE) return false;
  setMultiScratchScope(null);
  return true;
}

export function setVisitScratchNote(id: string, content: string): void {
  if (multiScratchRuntime.visitNotes.get(id) === content) return;
  multiScratchRuntime.visitNotes.set(id, content);
  emit();
}

export function subscribeScratchSync(listener: (origin: ScratchChangeOrigin) => void): () => void {
  multiScratchRuntime.scratchSyncListeners.add(listener);
  return () => {
    multiScratchRuntime.scratchSyncListeners.delete(listener);
  };
}

export function getAccountSyncedScratches(): readonly ScratchItem[] {
  if (multiScratchRuntime.scratchScope === GUEST_SCRATCH_SCOPE) return [];
  return multiScratchRuntime.state.scratches.filter((s) => s.id !== DEFAULT_NOTE_ID);
}

function sameScratch(a: ScratchItem, b: ScratchItem): boolean {
  if (a.updatedAt !== b.updatedAt) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

export function applyAccountSyncedScratches(rows: readonly unknown[]): void {
  if (multiScratchRuntime.scratchScope === GUEST_SCRATCH_SCOPE) return;
  const incoming = new Map<string, ScratchItem>();
  for (const row of rows) {
    const pad = normalizeScratch(row, () => {
      multiScratchRuntime.migratedOnLoad = true;
    });
    if (!pad || pad.id === DEFAULT_NOTE_ID || isScratchViewId(pad.id)) continue;
    incoming.set(pad.id, pad);
  }
  const kept: ScratchItem[] = [];
  for (const current of multiScratchRuntime.state.scratches) {
    if (current.id === DEFAULT_NOTE_ID) {
      kept.push(current);
      continue;
    }
    const next = incoming.get(current.id);
    if (!next) continue;
    incoming.delete(current.id);
    kept.push(sameScratch(current, next) ? current : next);
  }
  const added = [...incoming.values()].sort((a, b) => a.createdAt - b.createdAt);
  const scratches = [...kept, ...added];
  if (scratches.length === 0) scratches.push(...createDefaultItems());
  if (
    scratches.length === multiScratchRuntime.state.scratches.length &&
    scratches.every((scratch, index) => scratch === multiScratchRuntime.state.scratches[index])
  ) {
    return;
  }
  const ids = new Set(scratches.map((s) => s.id));
  const isTab = (id: string) => ids.has(id) || isScratchViewId(id);
  const fallback = (scratches.find((s) => !s.archived) ?? scratches[0]!).id;
  let columns = multiScratchRuntime.state.columns.filter(isTab);
  if (columns.length === 0) columns = [fallback];
  const columnWidths =
    columns.length === multiScratchRuntime.state.columns.length
      ? multiScratchRuntime.state.columnWidths
      : defaultWidthsForCount(columns.length);
  multiScratchRuntime.state = {
    ...multiScratchRuntime.state,
    scratches,
    activeId: columns[0]!,
    splitId: columns.length > 1 ? columns[1]! : null,
    columns,
    columnWidths,
  };
  persistStateImmediate();
  emitLoaded();
}

export function subscribeMultiScratches(callback: () => void): () => void {
  multiScratchRuntime.listeners.add(callback);
  return () => {
    multiScratchRuntime.listeners.delete(callback);
  };
}

export function getMultiScratches(): readonly ScratchItem[] {
  return multiScratchRuntime.state.scratches;
}

export function getActiveScratchId(): string {
  return multiScratchRuntime.state.activeId;
}

export function getActiveScratch(): ScratchItem | undefined {
  const { activeId, scratches } = multiScratchRuntime.state;
  if (isScratchViewId(activeId)) return undefined;
  return scratches.find((s) => s.id === activeId) ?? scratches[0];
}

export function isKnownTab(id: string): boolean {
  return isScratchViewId(id) || multiScratchRuntime.state.scratches.some((s) => s.id === id);
}

export function getScratch(id: string): ScratchItem | undefined {
  return multiScratchRuntime.state.scratches.find((s) => s.id === id);
}

export function scratchWithSavedNote(scratch: ScratchItem): ScratchItem {
  if (scratch.id !== DEFAULT_NOTE_ID || typeof getItemNote !== 'function') return scratch;
  if (multiScratchRuntime.scratchScope === GUEST_SCRATCH_SCOPE) {
    return {
      ...scratch,
      content: scratch.noteFormat === 'blocks' ? scratch.content : blocksJsonFromMarkdown(''),
      noteFormat: 'blocks',
    };
  }
  const { blocksJson } = decodePadNote(getItemNote(LEGACY_SCRATCH_NOTE_ID));
  return { ...scratch, content: blocksJson, noteFormat: 'blocks' };
}

export function resetMultiScratchesForTests(): void {
  if (multiScratchRuntime.persistTimer !== null) {
    clearTimeout(multiScratchRuntime.persistTimer);
    multiScratchRuntime.persistTimer = null;
  }
  multiScratchRuntime.scratchScope = GUEST_SCRATCH_SCOPE;
  multiScratchRuntime.scratchScopeReady = false;
  multiScratchRuntime.visitNotes.clear();
  const defaults = createDefaultItems();
  multiScratchRuntime.bootScratchIds = new Set(defaults.map((s) => s.id));
  multiScratchRuntime.migratedOnLoad = false;
  multiScratchRuntime.state = {
    scratches: defaults,
    activeId: defaults[0]!.id,
    splitId: null,
    columns: [defaults[0]!.id],
    columnWidths: [100],
    studioFocus: false,
  };
  multiScratchRuntime.announcedScratches = multiScratchRuntime.state.scratches;
  persistState(true);
  emit();
}
