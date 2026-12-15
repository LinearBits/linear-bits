/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLocalDraftStore } from './localDraftStore';

const KEY = 'linear-pad:test-draft';

function store() {
  return createLocalDraftStore<string[]>({
    key: KEY,
    parse: (raw) => (Array.isArray(raw) ? (raw as string[]) : null),
    empty: () => [],
    delayMs: 60_000,
  });
}

function setVisibility(state: 'hidden' | 'visible') {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  setVisibility('visible');
  localStorage.removeItem(KEY);
});

describe('createLocalDraftStore', () => {
  // A phone sent to the background often never fires `pagehide`; the pending
  // draft has to be written when the tab hides.
  it('writes a pending draft when the tab hides', () => {
    const drafts = store();
    const stop = drafts.subscribe(() => undefined);
    drafts.set(['a']);
    expect(localStorage.getItem(KEY)).toBeNull();
    setVisibility('hidden');
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['a']);
    stop();
  });

  it('stops listening once nobody reads it', () => {
    const drafts = store();
    drafts.subscribe(() => undefined)();
    drafts.set(['b']);
    setVisibility('hidden');
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('tells readers when a write did not reach storage, and when one does again', () => {
    const drafts = store();
    let emits = 0;
    const stop = drafts.subscribe(() => emits++);
    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    try {
      drafts.set(['a']);
      drafts.flush();
      expect(drafts.saveFailed()).toBe(true);
      expect(drafts.savedAt()).toBeNull();
      expect(emits).toBe(2);
    } finally {
      full.mockRestore();
    }
    drafts.set(['a', 'b']);
    drafts.flush();
    expect(drafts.saveFailed()).toBe(false);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['a', 'b']);
    stop();
  });
});
