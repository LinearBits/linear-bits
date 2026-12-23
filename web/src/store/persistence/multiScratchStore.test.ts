// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getLastStorageWriteFailure,
  installStorageWriteMonitor,
  resetStorageWriteFailuresForTests,
} from '@/store/persistence/storage';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  clearItemNote,
  getItemNote,
  SCRATCH_PAD_ITEM_ID,
  setItemNote,
} from '@/store/persistence/notes';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  createScratch,
  deleteScratch,
  duplicateScratch,
  ensureScratchForProblem,
  getActiveScratch,
  getActiveScratchId,
  getMultiScratches,
  getScratch,
  getVisitScratchNote,
  pinScratch,
  resetMultiScratchesForTests,
  setMultiScratchScope,
  setVisitScratchNote,
  updateScratch,
  setActiveScratchId,
  moveScratch,
  reorderScratch,
  closeOtherScratches,
  closeScratchesToRight,
  getSplitScratchId,
  setSplitScratchId,
  getSplitScratch,
  exportScratchFile,
  exportAllScratchesJson,
  flushPendingMultiScratchPersistence,
  getRecoverableLegacyScratchCount,
  importScratchesFromJson,
  SCRATCH_IMPORT_MAX_BYTES,
  SCRATCH_IMPORT_MAX_ITEMS,
  recoverLegacyScratches,
  getColumnCount,
  getColumnScratchIds,
  getColumnScratches,
  getColumnWidths,
  setColumnCount,
  setColumnScratch,
  closeColumn,
  setColumnWidths,
  resetColumnWidths,
  swapColumns,
  getStudioFocus,
  setStudioFocus,
  toggleStudioFocus,
  ensureScratchForSnippet,
  findSnippetScratch,
  snippetScratchKey,
  openInPane,
} from './multiScratchStore';
import { scratchViewId } from './scratchViews';
import {
  blocksJsonFromMarkdown,
  encodePadNote,
  plainTextFromNoteBlocks,
} from './scratchNoteBlocks';

describe('multiScratchStore', () => {
  beforeEach(() => {
    localStorage.clear();
    clearItemNote(SCRATCH_PAD_ITEM_ID);
    resetMultiScratchesForTests();
  });

  it('initializes with default multi-scratches including a default note', () => {
    const list = getMultiScratches();
    expect(list.length).toBeGreaterThanOrEqual(3);
    const active = getActiveScratch();
    expect(active).toBeDefined();
    expect(active?.id).toBe(getActiveScratchId());
  });

  it('creates a new scratch and sets it as active', () => {
    const created = createScratch({
      title: 'My Custom Scratch',
      type: 'code',
      codeLang: 'typescript',
      content: 'console.log("hello");',
      tags: ['custom'],
    });

    expect(created.title).toBe('My Custom Scratch');
    expect(getActiveScratchId()).toBe(created.id);
    expect(getScratch(created.id)?.content).toBe('console.log("hello");');
  });

  it('raises the save failure when the pad itself cannot be written', () => {
    const realSetItem = localStorage.setItem.bind(localStorage);
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store')) {
        throw new DOMException('full', 'QuotaExceededError');
      }
      realSetItem(key, value);
    });
    const runtime = createTestRuntime();
    installStorageWriteMonitor(runtime);
    try {
      createScratch({ title: 'Too big to keep', content: 'lost on reload' });
      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store'),
        reason: 'quota',
      });
    } finally {
      setItem.mockRestore();
      resetStorageWriteFailuresForTests(runtime, true);
    }
  });

  it('protects a quota-blocked edit from another tab and retries it on the next save', async () => {
    const key = STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store');
    const mine = createScratch({ title: 'Mine', content: 'saved version' });
    const durable = localStorage.getItem(key)!;
    const realSetItem = localStorage.setItem.bind(localStorage);
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((name, value) => {
      if (name === key) throw new DOMException('full', 'QuotaExceededError');
      realSetItem(name, value);
    });
    const runtime = createTestRuntime();
    installStorageWriteMonitor(runtime);
    try {
      updateScratch(mine.id, { content: 'new unsaved edit' });
      flushPendingMultiScratchPersistence();
      expect(localStorage.getItem(key)).toBe(durable);
      expect(getLastStorageWriteFailure(runtime)).toMatchObject({ key });
    } finally {
      setItem.mockRestore();
    }
    await Promise.resolve();
    localStorage.setItem(
      key,
      JSON.stringify([...JSON.parse(durable), { id: 'tab-b', title: 'Other tab' }]),
    );
    window.dispatchEvent(new StorageEvent('storage', { key }));
    expect(getScratch(mine.id)?.content).toBe('new unsaved edit');
    expect(getScratch('tab-b')?.title).toBe('Other tab');

    setStudioFocus(true);
    expect(localStorage.getItem(key)).toContain('new unsaved edit');
    expect(getLastStorageWriteFailure(runtime)).toBeNull();
    resetStorageWriteFailuresForTests(runtime, true);
  });

  it('writes migrated legacy note blocks before returning to the account', () => {
    const key = STORAGE_KEYS.MULTI_SCRATCH_SCOPED('account-notes-migrate', 'store');
    localStorage.setItem(
      key,
      JSON.stringify([
        { id: 'legacy-note', title: 'Older note', type: 'markdown', content: 'Keep these lines' },
      ]),
    );
    setMultiScratchScope('notes-migrate');
    const blocks = getScratch('legacy-note')?.content;
    expect(JSON.parse(localStorage.getItem(key)!)[0]).toMatchObject({
      noteFormat: 'blocks',
      content: blocks,
    });
    setMultiScratchScope(null);
    setMultiScratchScope('notes-migrate');
    expect(getScratch('legacy-note')?.content).toBe(blocks);
  });

  it('isolates browser scratch content by account and preserves each account on return', () => {
    const oldBrowserTabs = JSON.stringify([
      { id: 'unowned', title: 'Old browser tab', content: 'old' },
    ]);
    localStorage.setItem(STORAGE_KEYS.MULTI_SCRATCH_STORE, oldBrowserTabs);

    setMultiScratchScope('pro-user');
    const pro = createScratch({ title: 'Pro private code', content: 'pro-only' });
    setMultiScratchScope('free-user');
    expect(getScratch(pro.id)).toBeUndefined();
    const free = createScratch({ title: 'Free local code', content: 'free-only' });

    setMultiScratchScope(null);
    expect(getScratch(pro.id)).toBeUndefined();
    expect(getScratch(free.id)).toBeUndefined();
    setMultiScratchScope('pro-user');
    expect(getScratch(pro.id)?.content).toBe('pro-only');
    expect(getScratch(free.id)).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEYS.MULTI_SCRATCH_STORE)).toBe(oldBrowserTabs);
  });

  it('switching panes rewrites only the layout keys, not every pad', () => {
    const other = createScratch({ title: 'Other', content: 'x' });
    const first = getMultiScratches().find((s) => s.id !== other.id)!;
    const setItem = vi.spyOn(localStorage, 'setItem');
    try {
      setActiveScratchId(first.id);
      setActiveScratchId(other.id);
      const keys = setItem.mock.calls.map(([key]) => key);
      expect(keys).toContain(STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'active'));
      expect(keys).not.toContain(STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store'));
    } finally {
      setItem.mockRestore();
    }
  });

  it('moves a pad created before the account scope resolved into that account', () => {
    const early = createScratch({ title: 'Coach answer', content: 'saved while loading' });

    setMultiScratchScope('pro-user');

    expect(getScratch(early.id)?.content).toBe('saved while loading');
    expect(
      localStorage.getItem(STORAGE_KEYS.MULTI_SCRATCH_SCOPED('account-pro-user', 'store')),
    ).toContain('saved while loading');
    expect(
      localStorage.getItem(STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store')) ?? '',
    ).not.toContain('saved while loading');

    // Once the scope is known, a later switch never carries pads across accounts.
    const mine = createScratch({ title: 'Pro only', content: 'pro pad' });
    setMultiScratchScope('free-user');
    expect(getScratch(mine.id)).toBeUndefined();
    expect(getScratch(early.id)).toBeUndefined();
  });

  it('keeps temporary note text in memory and clears it on an account change', () => {
    setMultiScratchScope('free-user');
    setVisitScratchNote('default-scratch-note', 'visit-only idea');
    expect(getVisitScratchNote('default-scratch-note')).toBe('visit-only idea');
    expect(
      localStorage.getItem(STORAGE_KEYS.MULTI_SCRATCH_SCOPED('account-free-user', 'store')) ?? '',
    ).not.toContain('visit-only idea');
    setMultiScratchScope(null);
    expect(getVisitScratchNote('default-scratch-note')).toBe('');
  });

  it('recovers old browser tabs only after an account claims them', () => {
    const legacy = JSON.stringify([
      { id: 'default-scratch-note', title: 'Old synced note', content: 'do not import' },
      { id: 'older-code', title: 'Older code', type: 'code', content: 'return 42' },
    ]);
    localStorage.setItem(STORAGE_KEYS.MULTI_SCRATCH_STORE, legacy);
    expect(getRecoverableLegacyScratchCount()).toBe(0);

    setMultiScratchScope('owner');
    expect(getRecoverableLegacyScratchCount()).toBe(1);
    expect(recoverLegacyScratches()).toMatchObject({ importedCount: 1, errors: [] });
    expect(getScratch('older-code')?.content).toBe('return 42');
    expect(getScratch('default-scratch-note')?.content).not.toBe('do not import');
    expect(getRecoverableLegacyScratchCount()).toBe(0);
    expect(localStorage.getItem(STORAGE_KEYS.MULTI_SCRATCH_STORE)).toBe(legacy);

    setMultiScratchScope('another-owner');
    expect(getRecoverableLegacyScratchCount()).toBe(0);
    expect(getScratch('older-code')).toBeUndefined();
  });

  it('leaves a scratch alone when the saved fields already match', () => {
    const active = getActiveScratch()!;
    updateScratch(active.id, { content: 'keep me' });
    const saved = getScratch(active.id);
    updateScratch(active.id, { content: 'keep me' });
    expect(getScratch(active.id)).toBe(saved);
    updateScratch(active.id, { content: 'changed' });
    expect(getScratch(active.id)?.content).toBe('changed');
    expect(getScratch(active.id)).not.toBe(saved);
  });

  it('updates an existing scratch', () => {
    const active = getActiveScratch()!;
    updateScratch(active.id, { title: 'Renamed Title', content: 'new content' });

    const updated = getScratch(active.id);
    expect(updated?.title).toBe('Renamed Title');
    expect(updated?.content).toBe('new content');
  });

  it('duplicates an existing scratch', () => {
    const active = getActiveScratch()!;
    const copy = duplicateScratch(active.id);

    expect(copy).toBeDefined();
    expect(copy?.title).toContain(active.title);
    expect(copy?.id).not.toBe(active.id);
    expect(getActiveScratchId()).toBe(copy?.id);
  });

  it('exports and duplicates My Notes from the saved note, not its starter text', () => {
    setMultiScratchScope('account-notes');
    // ScratchNoteCard writes My Notes to the synced notes row only.
    setItemNote(SCRATCH_PAD_ITEM_ID, encodePadNote(blocksJsonFromMarkdown('edge: empty input')));

    expect(exportScratchFile('default-scratch-note')?.content).toContain('edge: empty input');
    expect(exportScratchFile('default-scratch-note')?.content).not.toContain('Jot down');
    expect(exportAllScratchesJson()).toContain('edge: empty input');

    const copy = duplicateScratch('default-scratch-note')!;
    expect(copy.noteFormat).toBe('blocks');
    expect(plainTextFromNoteBlocks(copy.content)).toContain('edge: empty input');
    expect(copy.content).not.toContain('Jot down');
  });

  it('pins and unpins a scratch', () => {
    const active = getMultiScratches()[1]!;
    pinScratch(active.id, true);
    expect(getScratch(active.id)?.pinned).toBe(true);

    pinScratch(active.id, false);
    expect(getScratch(active.id)?.pinned).toBe(false);
  });

  it('deletes a scratch and switches active to another scratch', () => {
    createScratch({ title: 'Temporary code' });
    const initialList = getMultiScratches();
    const toDelete = initialList[0]!;
    const nextExpected = initialList[1]!;

    expect(deleteScratch(toDelete.id)).toBe(true);
    expect(getScratch(toDelete.id)).toBeUndefined();
    expect(getActiveScratchId()).toBe(nextExpected.id);
  });

  it('does not allow deleting the last remaining scratch', () => {
    while (getMultiScratches().length > 1) {
      deleteScratch(
        getMultiScratches().find((scratch) => scratch.id !== 'default-scratch-note')!.id,
      );
    }
    expect(getMultiScratches().length).toBe(1);
    expect(deleteScratch(getMultiScratches()[0]!.id)).toBe(false);
  });

  it('keeps the default note and its saved account body through tab close actions', () => {
    setMultiScratchScope('account-notes');
    setItemNote(SCRATCH_PAD_ITEM_ID, 'account note');
    pinScratch('default-scratch-note', false);
    expect(getScratch('default-scratch-note')?.pinned).toBe(true);
    expect(deleteScratch('default-scratch-note')).toBe(false);
    closeOtherScratches('starter-algorithm-sandbox');
    moveScratch('default-scratch-note', 'right');
    closeScratchesToRight('starter-algorithm-sandbox');
    expect(getScratch('default-scratch-note')).toBeDefined();
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('account note');
  });

  it('ensures a scratch for a problem and reuses it if already created', () => {
    const s1 = ensureScratchForProblem('two-sum', 'Two Sum');
    expect(s1.problemId).toBe('two-sum');
    expect(s1.title).toBe('Two Sum Scratch');
    expect(getActiveScratchId()).toBe(s1.id);

    // Calling again returns the existing one without creating duplicate
    const countBefore = getMultiScratches().length;
    const s2 = ensureScratchForProblem('two-sum', 'Two Sum');
    expect(s2.id).toBe(s1.id);
    expect(getMultiScratches().length).toBe(countBefore);
  });

  it('creates a problem scratch of the requested type', () => {
    const board = ensureScratchForProblem('lru-cache', 'LRU Cache', 'whiteboard');
    expect(board.type).toBe('whiteboard');
    expect(board.problemId).toBe('lru-cache');
    expect(ensureScratchForProblem('lru-cache', 'LRU Cache', 'code').id).toBe(board.id);
  });

  it('syncs default note edits with legacy SCRATCH_PAD_ITEM_ID note', () => {
    setMultiScratchScope('account-notes');
    updateScratch('default-scratch-note', { content: 'Synced note content' });
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe('Synced note content');
  });

  it('syncs a default note that holds only an attachment, and keeps it when it echoes back', () => {
    setMultiScratchScope('account-notes');
    const body = encodePadNote(
      JSON.stringify([
        { id: 'img', type: 'image', content: '', props: { url: 'data:image/png;base64,AA==' } },
      ]),
    );
    updateScratch('default-scratch-note', { content: body });
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe(body);
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.NOTES(SCRATCH_PAD_ITEM_ID), newValue: body }),
    );
    expect(getScratch('default-scratch-note')?.content).toBe(body);
    expect(getItemNote(SCRATCH_PAD_ITEM_ID)).toBe(body);
  });

  it('keeps a whitespace-only default note when the cleared synced note echoes back', () => {
    setMultiScratchScope('account-notes');
    updateScratch('default-scratch-note', { content: '\n' });
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.NOTES(SCRATCH_PAD_ITEM_ID), newValue: null }),
    );
    expect(getScratch('default-scratch-note')?.content).toBe('\n');
  });

  it('reports false when deleting an unknown scratch', () => {
    const before = getMultiScratches();
    expect(deleteScratch('no-such-scratch')).toBe(false);
    expect(getMultiScratches()).toBe(before);
  });

  it('reloads another tab write and drops malformed persisted rows', () => {
    localStorage.setItem(
      STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store'),
      JSON.stringify([
        null,
        { title: 'no id' },
        { id: 'tab-b', title: 'From tab B' },
        { id: 'tab-b' },
      ]),
    );
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store') }),
    );
    const list = getMultiScratches();
    expect(list.map((s) => s.id)).toEqual(['tab-b']);
    expect(list[0]).toMatchObject({ content: '', tags: [], type: 'code', pinned: false });
    expect(getActiveScratchId()).toBe('tab-b');
  });

  it('keeps typing still inside the persist debounce over another tab write', async () => {
    const key = STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store');
    const mine = createScratch({ title: 'Mine' });
    await Promise.resolve();
    const persisted = JSON.parse(localStorage.getItem(key) ?? '[]') as Array<{ id: string }>;
    updateScratch(mine.id, { content: 'typed just now' }); // debounced, not yet written

    // The other tab writes the pad it knows, which still has the old body.
    localStorage.setItem(key, JSON.stringify([...persisted, { id: 'tab-b', title: 'From B' }]));
    window.dispatchEvent(new StorageEvent('storage', { key }));

    expect(getScratch(mine.id)?.content).toBe('typed just now');
    expect(getScratch('tab-b')).toBeDefined();
  });

  it('moves and reorders scratches in the tab list', () => {
    const s1 = createScratch({ title: 'Item 1' });
    const s2 = createScratch({ title: 'Item 2' });
    const listBefore = getMultiScratches().map((s) => s.id);
    expect(listBefore[0]).toBe(s2.id);

    // Move left and right
    expect(moveScratch(s2.id, 'right')).toBe(true);
    expect(getMultiScratches()[0]!.id).not.toBe(s2.id);

    // Reorder scratch
    expect(reorderScratch(s1.id, 0)).toBe(true);
    expect(getMultiScratches()[0]!.id).toBe(s1.id);
  });

  it('closes other scratches while preserving pinned and target scratches', () => {
    const list = getMultiScratches();
    const target = list[0]!;
    const pinned = list[1]!;
    pinScratch(pinned.id, true);

    const closed = closeOtherScratches(target.id);
    expect(closed).toBeGreaterThan(0);
    const remaining = getMultiScratches().map((s) => s.id);
    expect(remaining).toContain(target.id);
    expect(remaining).toContain(pinned.id);
  });

  it('closes scratches to the right of the target', () => {
    resetMultiScratchesForTests();
    const list = getMultiScratches();
    const target = list[0]!;
    const removed = list[1]!;
    setVisitScratchNote(removed.id, 'temporary note');
    const closed = closeScratchesToRight(target.id);
    expect(closed).toBeGreaterThan(0);
    expect(getMultiScratches().map((s) => s.id)).toEqual([target.id]);
    expect(getVisitScratchNote(removed.id)).toBe('');
  });

  it('manages split-pane scratch selection and cleans up on delete or activation', () => {
    const list = getMultiScratches();
    const first = list[1]!;
    const second = list[2]!;
    setActiveScratchId(first.id);

    expect(getSplitScratchId()).toBeNull();
    setSplitScratchId(second.id);
    expect(getSplitScratchId()).toBe(second.id);
    expect(getSplitScratch()?.id).toBe(second.id);

    // Cannot split with the currently active scratch
    setSplitScratchId(first.id);
    expect(getSplitScratchId()).toBe(second.id);

    // Activating the split scratch trades the two panes instead of closing one
    setActiveScratchId(second.id);
    expect(getColumnScratchIds()).toEqual([second.id, first.id]);
    expect(getSplitScratchId()).toBe(first.id);

    // Deleting the split scratch resets split
    deleteScratch(first.id);
    expect(getSplitScratchId()).toBeNull();
  });

  it('exports individual scratches and full backup bundle, and imports safely', () => {
    const active = getActiveScratch()!;
    const exportedFile = exportScratchFile(active.id);
    expect(exportedFile).toBeDefined();
    expect(exportedFile?.filename).toMatch(/\.(ts|py|md|excalidraw\.json)$/);
    expect(typeof exportedFile?.content).toBe('string');

    // Full export
    const json = exportAllScratchesJson();
    expect(json).toContain('"version": 1');
    expect(json).toContain(active.id);

    // Import
    const result = importScratchesFromJson(json);
    expect(result.importedCount).toBeGreaterThan(0);
    expect(result.errors.length).toBe(0);
    // The imported scratch is active AND shown in column 1.
    expect(getColumnScratchIds()[0]).toBe(getActiveScratch()!.id);
    expect(getActiveScratch()!.title).toContain('(Imported)');
  });

  it('starts a problem scratch in Java with a runnable starter', () => {
    const scratch = ensureScratchForProblem('two-sum-sorted', 'Two Sum II');
    expect(scratch.codeLang).toBe('java');
    expect(scratch.content).toContain('public static void main(String[] args)');
    expect(scratch.content).toContain('Scratchpad for: Two Sum II');
    // The canonical stub's pattern tags survive even though its code is TypeScript.
    expect(scratch.tags).toContain('two-pointers');

    // Production Go is 1.16: no `any`.
    const go = ensureScratchForProblem('go-only-problem', 'Go Only', 'code', 'go');
    expect(go.content).toContain('func solution() interface{}');
    expect(go.content).not.toMatch(/\bany\b/);

    // A backslash in a title cannot turn into a Java unicode escape.
    const escaped = ensureScratchForProblem('path-problem', 'C:\\users path', 'code', 'java');
    expect(escaped.content).toContain('Scratchpad for: C:\\\\users path');
  });

  it('hydrates canonical algorithm interview stubs on problem scratch ensure', () => {
    const twoSumScratch = ensureScratchForProblem(
      'two-sum-sorted',
      'Two Sum II',
      'code',
      'typescript',
    );
    expect(twoSumScratch.content).toContain('function twoSum');
    expect(twoSumScratch.content).toContain('assertEqual');
    expect(twoSumScratch.tags).toContain('two-pointers');
  });

  it('manages 1, 2, and 3 column layout modes, widths, and column assignments', () => {
    const scratches = getMultiScratches();
    expect(scratches.length).toBeGreaterThanOrEqual(3);

    // Initial state: 1 column
    expect(getColumnCount()).toBe(1);
    expect(getColumnScratchIds().length).toBe(1);
    expect(getColumnScratches().length).toBe(1);
    expect(getColumnWidths()).toEqual([100]);

    // Switch to 2 columns
    setColumnCount(2);
    expect(getColumnCount()).toBe(2);
    expect(getColumnScratchIds().length).toBe(2);
    expect(getColumnWidths()).toEqual([50, 50]);
    expect(getSplitScratchId()).toBe(getColumnScratchIds()[1]);

    // Switch to 3 columns
    setColumnCount(3);
    expect(getColumnCount()).toBe(3);
    expect(getColumnScratchIds().length).toBe(3);
    expect(getColumnWidths()).toEqual([33.33, 33.33, 33.34]);

    // Set a specific scratch in column 2
    const target = scratches[0]!;
    setColumnScratch(1, target.id);
    expect(getColumnScratchIds()[1]).toBe(target.id);

    // Swap columns 0 and 1
    const col0Before = getColumnScratchIds()[0];
    const col1Before = getColumnScratchIds()[1];
    swapColumns(0, 1);
    expect(getColumnScratchIds()[0]).toBe(col1Before);
    expect(getColumnScratchIds()[1]).toBe(col0Before);

    // Adjust column widths
    setColumnWidths([40, 30, 30]);
    expect(getColumnWidths()).toEqual([40, 30, 30]);

    // Reset column widths
    resetColumnWidths();
    expect(getColumnWidths()).toEqual([33.33, 33.33, 33.34]);

    // Close column 2 (reducing to 2 columns)
    closeColumn(2);
    expect(getColumnCount()).toBe(2);
    expect(getColumnScratchIds().length).toBe(2);
    expect(getColumnWidths()).toEqual([50, 50]);

    // Cannot close when down to 1 column
    closeColumn(1);
    expect(getColumnCount()).toBe(1);
    closeColumn(0); // Should be a no-op
    expect(getColumnCount()).toBe(1);
  });

  it('opens a new or duplicated scratch in the pane it is asked for', () => {
    setColumnCount(3);
    const before = getColumnScratchIds();
    const created = createScratch({ title: 'Here', type: 'code' }, { pane: 2 });
    expect(getColumnScratchIds()).toEqual([before[0], before[1], created.id]);
    const copy = duplicateScratch(created.id, { pane: 1 })!;
    expect(getColumnScratchIds()).toEqual([before[0], copy.id, created.id]);
    expect(getSplitScratchId()).toBe(copy.id);
    // No placement, or a pane that does not exist: pane 1, as before.
    const first = createScratch({ title: 'First', type: 'code' }, { pane: 7 });
    expect(getColumnScratchIds()[0]).toBe(first.id);
    expect(getActiveScratchId()).toBe(first.id);
  });

  it('swaps instead of opening a scratch twice when a later column is activated', () => {
    setColumnCount(3);
    const [a, b, c] = getColumnScratchIds();
    setActiveScratchId(c!);
    expect(getColumnScratchIds()).toEqual([c, b, a]);
    expect(getSplitScratchId()).toBe(b);
    setActiveScratchId(b!);
    expect(getColumnScratchIds()).toEqual([b, c, a]);
    expect(getSplitScratchId()).toBe(c);
  });

  it('keeps column widths in step when a column assignment adds a column', () => {
    const [, second] = getMultiScratches();
    setColumnScratch(1, second!.id);
    expect(getColumnScratchIds().length).toBe(2);
    expect(getColumnWidths()).toEqual([50, 50]);
  });

  describe('library views as tabs', () => {
    const bookmarks = scratchViewId('bookmarks');
    const notes = scratchViewId('notes');

    it('opens a view in a pane beside scratches and keeps it through a reload', () => {
      setActiveScratchId(bookmarks);
      expect(getActiveScratchId()).toBe(bookmarks);
      // Pane 1 holds no scratch while a view is there.
      expect(getActiveScratch()).toBeUndefined();

      const [note] = getMultiScratches();
      expect(openInPane(1, note!.id)).toBe(1);
      expect(getColumnScratchIds()).toEqual([bookmarks, note!.id]);

      // Another tab's write reloads from storage: the view survives validation.
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      expect(getColumnScratchIds()).toEqual([bookmarks, note!.id]);
      expect(getActiveScratchId()).toBe(bookmarks);
    });

    it('trades panes instead of showing one tab twice, and adds a pane one past the last', () => {
      const [a, b] = getMultiScratches();
      setActiveScratchId(a!.id);
      expect(openInPane(1, notes)).toBe(1);
      expect(getColumnScratchIds()).toEqual([a!.id, notes]);
      expect(getColumnWidths()).toEqual([50, 50]);

      // Already open: the panes swap.
      expect(openInPane(0, notes)).toBe(0);
      expect(getColumnScratchIds()).toEqual([notes, a!.id]);

      // One past the last pane adds one, unless the tab is already open.
      expect(openInPane(2, a!.id)).toBe(1);
      expect(getColumnScratchIds()).toEqual([notes, a!.id]);
      expect(openInPane(2, b!.id)).toBe(2);
      expect(getColumnScratchIds()).toEqual([notes, a!.id, b!.id]);
      // Three is the most: a later index lands in pane 3.
      expect(openInPane(5, bookmarks)).toBe(2);
      expect(getColumnScratchIds()).toEqual([notes, a!.id, bookmarks]);
    });

    it('rejects unknown ids and keeps views open when scratches are deleted', () => {
      expect(openInPane(0, 'view-nope')).toBe(-1);
      expect(openInPane(0, 'missing-scratch')).toBe(-1);
      const created = createScratch({ title: 'Temp', type: 'code' });
      openInPane(1, bookmarks);
      expect(getColumnScratchIds()).toEqual([created.id, bookmarks]);
      deleteScratch(created.id);
      expect(getColumnScratchIds()).toEqual([bookmarks]);
      expect(getActiveScratchId()).toBe(bookmarks);
    });

    it('fills extra panes with library views once every scratch is shown', () => {
      setColumnCount(3);
      expect(new Set(getColumnScratchIds()).size).toBe(3);
      const keep = getMultiScratches()[0]!;
      closeOtherScratches(keep.id);
      setColumnCount(1);
      setColumnCount(3);
      const columns = getColumnScratchIds();
      expect(new Set(columns).size).toBe(3);
      expect(columns).toContain(bookmarks);
    });

    it('never lets a stored or imported scratch take a view id', () => {
      localStorage.setItem(
        STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store'),
        JSON.stringify([
          { id: bookmarks, title: 'Impostor', type: 'code', content: 'x' },
          { id: 'real', title: 'Real', type: 'code', content: 'y' },
        ]),
      );
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      // The row is kept under an id of its own, never as the view.
      expect(getMultiScratches().map((s) => s.title)).toEqual(['Impostor', 'Real']);
      expect(getMultiScratches().some((s) => s.id === bookmarks)).toBe(false);

      const result = importScratchesFromJson(
        JSON.stringify([{ id: notes, title: 'Imported', type: 'code', content: 'z' }]),
      );
      expect(result.importedCount).toBe(1);
      expect(getMultiScratches().some((s) => s.id === notes)).toBe(false);
      expect(getMultiScratches().some((s) => s.title === 'Imported (Imported)')).toBe(true);
    });
  });

  it('refuses a backup over the import caps without touching the pad', () => {
    const before = getMultiScratches().map((s) => s.id);
    const many = Array.from({ length: SCRATCH_IMPORT_MAX_ITEMS + 1 }, (_, i) => ({
      id: `bulk-${i}`,
      title: `Bulk ${i}`,
      type: 'code',
      content: 'x',
    }));
    const tooMany = importScratchesFromJson(JSON.stringify(many));
    expect(tooMany.importedCount).toBe(0);
    expect(tooMany.errors[0]).toContain(`at most ${SCRATCH_IMPORT_MAX_ITEMS}`);

    const huge = importScratchesFromJson(
      JSON.stringify({
        scratches: [
          {
            id: 'huge',
            title: 'Huge',
            type: 'code',
            content: 'é'.repeat(SCRATCH_IMPORT_MAX_BYTES / 2),
          },
        ],
      }),
    );
    expect(huge.importedCount).toBe(0);
    expect(huge.errors[0]).toMatch(
      /holds 2\.0 MB of scratches; one import can add at most 2\.0 MB/,
    );
    expect(getMultiScratches().map((s) => s.id)).toEqual(before);

    const fits = importScratchesFromJson(JSON.stringify(many.slice(0, SCRATCH_IMPORT_MAX_ITEMS)));
    expect(fits).toEqual({ importedCount: SCRATCH_IMPORT_MAX_ITEMS, errors: [] });
  });

  it('toggles and manages studio focus mode', () => {
    expect(getStudioFocus()).toBe(false);
    setStudioFocus(true);
    expect(getStudioFocus()).toBe(true);
    toggleStudioFocus();
    expect(getStudioFocus()).toBe(false);
  });

  describe('lesson and snippet binding', () => {
    const snippet = {
      key: snippetScratchKey('lesson-go-basics-hello', 'go'),
      itemId: 'lesson-go-basics-hello',
      lang: 'go',
      source: 'package main\nfunc main() {}\n',
      stdin: '',
      expectedStdout: 'hi\n',
      gateItemId: 'go-basics',
    };
    const lesson = { lessonId: 'go-basics', lessonTitle: 'Go basics', blockId: 'hello' };

    it('keeps one scratch per snippet key and its draft across reopenings', () => {
      const first = ensureScratchForSnippet({
        snippet,
        title: 'Go basics · hello',
        seedDraft: 'draft 1',
        lesson,
      });
      expect(first).toMatchObject({
        type: 'code',
        codeLang: 'go',
        content: 'draft 1',
        lesson,
        snippet,
      });
      updateScratch(first.id, { content: 'my edit' });

      const again = ensureScratchForSnippet({
        snippet: { ...snippet, source: 'package main\n// revised lesson\n' },
        title: 'ignored',
        seedDraft: 'ignored',
        lesson,
      });
      expect(again.id).toBe(first.id);
      expect(again.content).toBe('my edit');
      // The binding follows a lesson edit; the draft does not.
      expect(again.snippet?.source).toContain('revised lesson');
      expect(getMultiScratches().filter((s) => s.snippet?.key === snippet.key)).toHaveLength(1);
      expect(getActiveScratchId()).toBe(first.id);
    });

    it('keeps a problem’s pad and a snippet on that problem as two tabs', () => {
      const fromSnippet = ensureScratchForSnippet({
        snippet: {
          ...snippet,
          key: 'snippet:aside-two-sum:python',
          itemId: 'aside-two-sum',
          lang: 'python',
        },
        title: 'Two Sum · python',
        seedDraft: 'print(1)',
        problemId: 'two-sum',
      });
      const pad = ensureScratchForProblem('two-sum', 'Two Sum');
      expect(pad.id).not.toBe(fromSnippet.id);
      expect(pad.snippet).toBeUndefined();
      expect(ensureScratchForProblem('two-sum').id).toBe(pad.id);
    });

    it('a duplicate keeps the lesson chip but not the snippet identity', () => {
      const original = ensureScratchForSnippet({ snippet, title: 't', seedDraft: 'x', lesson });
      const copy = duplicateScratch(original.id)!;
      expect(copy.lesson).toEqual(lesson);
      expect(copy.snippet).toBeUndefined();
      expect(findSnippetScratch(snippet.key)?.id).toBe(original.id);
    });

    it('survives a backup round trip with its bindings, examples, and Java', () => {
      const bound = ensureScratchForSnippet({ snippet, title: 'bound', seedDraft: 'x', lesson });
      const java = createScratch({
        title: 'Java',
        type: 'code',
        codeLang: 'java',
        content: 'class Main {}',
        problemId: 'two-sum',
        examples: [{ id: 'e1', label: 'Case 1', input: '[1,2]', expected: '3' }],
      });
      const backup = exportAllScratchesJson();
      resetMultiScratchesForTests();

      expect(importScratchesFromJson(backup).errors).toEqual([]);
      const restoredBound = getMultiScratches().find((s) => s.id === bound.id)!;
      expect(restoredBound).toMatchObject({ lesson, snippet });
      const restoredJava = getMultiScratches().find((s) => s.id === java.id)!;
      expect(restoredJava).toMatchObject({
        codeLang: 'java',
        problemId: 'two-sum',
        examples: [{ id: 'e1', label: 'Case 1', input: '[1,2]', expected: '3' }],
      });
      expect(exportScratchFile(restoredJava)?.filename).toBe('java.java');
    });
  });

  it('loads older rows and unknown fields, and migrates a text note tab to blocks once', () => {
    localStorage.setItem(
      STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store'),
      JSON.stringify([
        {
          id: 'old-note',
          title: 'Old',
          type: 'markdown',
          content: '# Plan\n- [x] done',
          futureField: 1,
        },
        {
          id: 'old-code',
          title: 'Code',
          type: 'code',
          codeLang: 'go',
          content: 'x',
          lesson: { bogus: true },
        },
        { id: 'default-scratch-note', title: 'My Notes', type: 'markdown', content: 'synced text' },
      ]),
    );
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store') }),
    );

    const note = getScratch('old-note')!;
    expect(note.noteFormat).toBe('blocks');
    expect(plainTextFromNoteBlocks(note.content)).toBe('Plan\n[x] done');
    const code = getScratch('old-code')!;
    expect(code).toMatchObject({ codeLang: 'go', content: 'x' });
    expect(code.lesson).toBeUndefined();
    // The pinned pad mirror keeps the synced note's own encoding.
    expect(getScratch('default-scratch-note')).toMatchObject({ content: 'synced text' });
    expect(getScratch('default-scratch-note')?.noteFormat).toBeUndefined();

    // Migrated once: a block document is never converted again.
    const migrated = note.content;
    window.dispatchEvent(
      new StorageEvent('storage', { key: STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store') }),
    );
    updateScratch('old-note', { title: 'Old!' });
    expect(getScratch('old-note')!.content).toBe(migrated);
  });

  it('preserves per-account My Notes across sign-out notesSync.reset()', async () => {
    const { notesSyncForTests } = await import('@/store/persistence/notes');
    setMultiScratchScope('user-keep');
    updateScratch('default-scratch-note', { content: 'Keep my private notes' });
    expect(getScratch('default-scratch-note')?.content).toBe('Keep my private notes');

    // Sign-out runs notesSync.reset() before setMultiScratchScope(null).
    notesSyncForTests.reset();
    setMultiScratchScope(null);

    // Signing back into the same account restores the vaulted scratch note intact.
    setMultiScratchScope('user-keep');
    expect(getScratch('default-scratch-note')?.content).toBe('Keep my private notes');
  });
});
