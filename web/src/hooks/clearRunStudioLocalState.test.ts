import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS, STORAGE_NS } from '@/store/storageKeys';
import { clearRunStudioLocalState } from './clearRunStudioLocalState';

function createOpaqueStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

describe('clearRunStudioLocalState', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the Storage API to clear account data while preserving device preferences', () => {
    const storage = createOpaqueStorage();
    const draftKey = STORAGE_KEYS.RUN_DRAFT('two-sum', 0);
    const attemptKey = STORAGE_KEYS.RUN_RECALL_ATTEMPT('two-sum', 'go:hash-map');
    const historyKey = STORAGE_KEYS.RUN_HISTORY('account-a', 'two-sum', 0);
    const legacyHistoryKey = `${STORAGE_NS}:run-history:two-sum:0`;
    const lessonStdinKey = STORAGE_KEYS.LESSON_RUN_STDIN('binary-search-reading', 'go');
    const lessonHistoryKey = STORAGE_KEYS.LESSON_RUN_HISTORY('binary-search-reading', 'go');
    const lessonSnapshotsKey = STORAGE_KEYS.LESSON_RUN_SNAPSHOTS('binary-search-reading', 'go');
    const phaseKey = STORAGE_KEYS.CODE_PHASE('two-sum', 'go');
    const reassembleKey = STORAGE_KEYS.REASSEMBLE_PROGRESS('two-sum', 'go');
    const rushBestKey = STORAGE_KEYS.ASSEMBLE_GAME_BEST('rush', 'account-a:two-sum:go');
    const preferenceKey = STORAGE_KEYS.RUN_AUTOCOMPLETE;
    storage.setItem(draftKey, 'draft');
    storage.setItem(attemptKey, 'attempt');
    storage.setItem(historyKey, 'history');
    storage.setItem(legacyHistoryKey, 'old history');
    storage.setItem(lessonStdinKey, 'lesson stdin');
    storage.setItem(lessonHistoryKey, 'lesson history');
    storage.setItem(lessonSnapshotsKey, 'lesson snapshots');
    storage.setItem(phaseKey, '"recall"');
    storage.setItem(reassembleKey, '{"placedIds":["first"],"trayIds":[],"mistakes":0}');
    storage.setItem(rushBestKey, '5');
    storage.setItem(preferenceKey, 'enabled');
    vi.stubGlobal('localStorage', storage);

    clearRunStudioLocalState();

    expect(storage.getItem(draftKey)).toBeNull();
    expect(storage.getItem(attemptKey)).toBeNull();
    expect(storage.getItem(historyKey)).toBeNull();
    expect(storage.getItem(legacyHistoryKey)).toBeNull();
    expect(storage.getItem(lessonStdinKey)).toBeNull();
    expect(storage.getItem(lessonHistoryKey)).toBeNull();
    expect(storage.getItem(lessonSnapshotsKey)).toBeNull();
    expect(storage.getItem(phaseKey)).toBeNull();
    expect(storage.getItem(reassembleKey)).toBeNull();
    expect(storage.getItem(rushBestKey)).toBeNull();
    expect(storage.getItem(preferenceKey)).toBe('enabled');
  });
});
