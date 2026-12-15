// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from 'vitest';
import { clearItemNote, SCRATCH_PAD_ITEM_ID } from '@/store/persistence/notes';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  archiveScratch,
  closeOtherScratches,
  createScratch,
  duplicateScratch,
  ensureScratchForProblem,
  exportAllScratchesJson,
  getColumnScratchIds,
  getMultiScratches,
  getScratch,
  importScratchesFromJson,
  openInPane,
  resetMultiScratchesForTests,
  setMultiScratchScope,
} from './multiScratchStore';

const NOTE = 'default-scratch-note';
const SANDBOX = 'starter-algorithm-sandbox';

/** Reloads the guest pad from localStorage, as a fresh page would. */
function reload() {
  setMultiScratchScope('someone-else');
  setMultiScratchScope(null);
}

describe('multiScratchStore archive', () => {
  beforeEach(() => {
    localStorage.clear();
    clearItemNote(SCRATCH_PAD_ITEM_ID);
    resetMultiScratchesForTests();
  });

  it('archives and restores a scratch without deleting it', () => {
    const before = getMultiScratches().length;
    expect(archiveScratch(SANDBOX, true)).toBe(true);
    const archived = getScratch(SANDBOX)!;
    expect(archived.archived).toBe(true);
    expect(Number.isNaN(Date.parse(archived.archivedAt!))).toBe(false);
    expect(getMultiScratches()).toHaveLength(before);

    expect(archiveScratch(SANDBOX, false)).toBe(true);
    expect(getScratch(SANDBOX)?.archived).toBeUndefined();
    expect(getScratch(SANDBOX)?.archivedAt).toBeUndefined();
  });

  it('never archives My Notes or the last working scratch', () => {
    expect(archiveScratch(NOTE, true)).toBe(false);
    expect(getScratch(NOTE)?.archived).toBeUndefined();
    for (const scratch of getMultiScratches()) {
      if (scratch.id !== NOTE) archiveScratch(scratch.id, true);
    }
    // Only My Notes is left working, and it is the reserved tab.
    expect(
      getMultiScratches()
        .filter((s) => !s.archived)
        .map((s) => s.id),
    ).toEqual([NOTE]);
  });

  it('moves the open tab off an archived scratch', () => {
    openInPane(0, SANDBOX);
    openInPane(1, NOTE);
    expect(getColumnScratchIds()).toEqual([SANDBOX, NOTE]);
    archiveScratch(SANDBOX, true);
    expect(getColumnScratchIds()).toEqual([NOTE]);
  });

  it('keeps the archived field through a reload, export and import', () => {
    archiveScratch(SANDBOX, true);
    const archivedAt = getScratch(SANDBOX)!.archivedAt;
    reload();
    expect(getScratch(SANDBOX)).toMatchObject({ archived: true, archivedAt });

    const backup = exportAllScratchesJson();
    resetMultiScratchesForTests();
    expect(getScratch(SANDBOX)?.archived).toBeUndefined();
    importScratchesFromJson(backup);
    const imported = getMultiScratches().find(
      (s) => s.title.endsWith('(Imported)') && s.type === 'code' && s.archived,
    );
    expect(imported?.archivedAt).toBe(archivedAt);
  });

  it('drops an archived flag on My Notes, or one that is not true, when normalizing', () => {
    localStorage.setItem(
      STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store'),
      JSON.stringify([
        { id: NOTE, title: 'My Notes', type: 'markdown', content: '', archived: true },
        { id: 'x-1', title: 'Old', type: 'code', content: '', archived: 'yes' },
      ]),
    );
    reload();
    expect(getScratch(NOTE)?.archived).toBeUndefined();
    expect(getScratch('x-1')?.archived).toBeUndefined();
  });

  it('keeps archived scratches through close-others and out of duplicates', () => {
    const extra = createScratch({ title: 'Extra' });
    archiveScratch(extra.id, true);
    closeOtherScratches(NOTE);
    expect(getScratch(extra.id)?.archived).toBe(true);
    const copy = duplicateScratch(extra.id)!;
    expect(copy.archived).toBeUndefined();
    expect(copy.archivedAt).toBeUndefined();
  });

  it('restores a problem pad when the problem opens it again', () => {
    const pad = ensureScratchForProblem('two-sum', 'Two Sum');
    archiveScratch(pad.id, true);
    const reopened = ensureScratchForProblem('two-sum', 'Two Sum');
    expect(reopened.id).toBe(pad.id);
    expect(reopened.archived).toBeUndefined();
  });
});
