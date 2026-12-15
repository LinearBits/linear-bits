import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  clearInterviewHostRoom,
  isPersistedInterviewHostRoom,
  markInterviewHostRoom,
} from './hostRoom';

function mockStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
}

describe('hostRoom persistence', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mockStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('marks and clears host room by normalized code', () => {
    markInterviewHostRoom(' abcd ');
    expect(isPersistedInterviewHostRoom('abcd')).toBe(true);
    expect(isPersistedInterviewHostRoom('ABCD')).toBe(true);
    clearInterviewHostRoom();
    expect(isPersistedInterviewHostRoom('ABCD')).toBe(false);
  });
});
