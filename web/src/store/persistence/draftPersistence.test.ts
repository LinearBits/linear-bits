import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { codeDraftsSnapshot, resetCodeDraftsForTests } from './codeDrafts';
import {
  clearPersistedDraft,
  flushPersistedDraftWritesForTests,
  loadPersistedDraft,
  savePersistedDraft,
} from './draftPersistence';
import { abandonPersistedDraftWrites } from './persistedDraftWriteQueue';

function mockStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => map.set(k, v),
    removeItem: (k: string) => map.delete(k),
    clear: () => map.clear(),
  };
}

const DRAFT_KEY = 'linear-pad:draft:foo:0';

describe('draftPersistence', () => {
  beforeEach(() => {
    abandonPersistedDraftWrites();
    vi.stubGlobal('localStorage', mockStorage());
    vi.stubGlobal('sessionStorage', mockStorage());
    vi.stubGlobal('performance', {
      getEntriesByType: () => [{ type: 'navigate' }],
    });
    resetCodeDraftsForTests();
  });

  afterEach(() => {
    abandonPersistedDraftWrites();
    vi.unstubAllGlobals();
  });

  it('saves and restores draft on SPA item switch', () => {
    savePersistedDraft(DRAFT_KEY, 'func main() {}');
    expect(loadPersistedDraft(DRAFT_KEY, { itemSwitch: true })).toBe('func main() {}');
  });

  it('restores draft on navigation when localStorage has a saved attempt', () => {
    savePersistedDraft(DRAFT_KEY, 'saved attempt');
    flushPersistedDraftWritesForTests();
    expect(loadPersistedDraft(DRAFT_KEY)).toBe('saved attempt');
  });

  it('restores draft on soft reload', () => {
    savePersistedDraft(DRAFT_KEY, 'draft text');
    flushPersistedDraftWritesForTests();
    vi.stubGlobal('performance', {
      getEntriesByType: () => [{ type: 'reload' }],
    });
    expect(loadPersistedDraft(DRAFT_KEY)).toBe('draft text');
  });

  it('restores the attempt on a reload no pagehide marked (crash, killed tab)', () => {
    savePersistedDraft(DRAFT_KEY, 'draft text');
    flushPersistedDraftWritesForTests();
    vi.stubGlobal('performance', {
      getEntriesByType: () => [{ type: 'reload' }],
    });
    // Hiding it here showed the starter, and the first keystroke saved over it.
    expect(loadPersistedDraft(DRAFT_KEY)).toBe('draft text');
    savePersistedDraft(DRAFT_KEY, 'draft text!');
    flushPersistedDraftWritesForTests();
    expect(localStorage.getItem(DRAFT_KEY)).toBe('draft text!');
  });

  it('returns empty when nothing is saved', () => {
    expect(loadPersistedDraft(DRAFT_KEY)).toBe('');
  });

  it('removes the storage key when saving an empty draft', () => {
    savePersistedDraft(DRAFT_KEY, 'text');
    flushPersistedDraftWritesForTests();
    savePersistedDraft(DRAFT_KEY, '');
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('clearPersistedDraft removes the key and records an empty sync row', () => {
    savePersistedDraft(DRAFT_KEY, 'text');
    flushPersistedDraftWritesForTests();
    clearPersistedDraft(DRAFT_KEY);
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(codeDraftsSnapshot().drafts['foo']?.['0']).toMatchObject({ code: '' });
  });

  it('keeps a clear visible while the browser is refusing the removal', () => {
    localStorage.setItem(DRAFT_KEY, 'stale draft');
    const removeItem = vi.spyOn(localStorage, 'removeItem').mockImplementationOnce(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    try {
      clearPersistedDraft(DRAFT_KEY);
      expect(localStorage.getItem(DRAFT_KEY)).toBe('stale draft');
      expect(loadPersistedDraft(DRAFT_KEY)).toBe('');
    } finally {
      removeItem.mockRestore();
    }
    flushPersistedDraftWritesForTests();
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('saving an empty draft also records an empty row so the clear reaches the push channel', () => {
    savePersistedDraft(DRAFT_KEY, 'text');
    savePersistedDraft(DRAFT_KEY, '');
    expect(codeDraftsSnapshot().drafts['foo']?.['0']).toMatchObject({ code: '' });
  });

  it('coalesces per-key localStorage writes across a keystroke burst', () => {
    const writes: string[] = [];
    const real = localStorage.setItem.bind(localStorage);
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      if (key === DRAFT_KEY) writes.push(value);
      real(key, value);
    });
    for (let i = 1; i <= 8; i += 1) savePersistedDraft(DRAFT_KEY, `v${i}`);
    expect(writes).toHaveLength(0);
    expect(loadPersistedDraft(DRAFT_KEY, { itemSwitch: true })).toBe('v8');
    flushPersistedDraftWritesForTests();
    expect(writes).toHaveLength(1);
    expect(writes[0]).toBe('v8');
    setItem.mockRestore();
  });
});
