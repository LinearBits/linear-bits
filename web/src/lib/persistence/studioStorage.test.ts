// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { readStored, removeStored, writeStored } from './studioStorage';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('studioStorage', () => {
  it('round-trips a validated value', () => {
    expect(writeStored('local', 'k', { a: 1 })).toBe(true);
    const v = readStored(
      'local',
      'k',
      (raw) => raw as { a: number },
      () => ({ a: 0 }),
    );
    expect(v.a).toBe(1);
  });

  it('returns the fallback for missing, malformed, or rejected data', () => {
    expect(
      readStored(
        'local',
        'missing',
        () => null,
        () => 'fb',
      ),
    ).toBe('fb');
    localStorage.setItem('bad', '{not json');
    expect(
      readStored(
        'local',
        'bad',
        (r) => r as string,
        () => 'fb',
      ),
    ).toBe('fb');
    writeStored('local', 'reject', { a: 1 });
    expect(
      readStored(
        'local',
        'reject',
        () => null,
        () => 'fb',
      ),
    ).toBe('fb'); // validator rejects
  });

  it('removes keys', () => {
    writeStored('local', 'k', 1);
    expect(removeStored('local', 'k')).toBe(true);
    expect(localStorage.getItem('k')).toBeNull();
  });

  it('reports storage write and removal failures', () => {
    vi.spyOn(window.localStorage, 'setItem').mockImplementationOnce(() => {
      throw new Error('quota');
    });
    expect(writeStored('local', 'full', 1)).toBe(false);

    vi.spyOn(window.localStorage, 'removeItem').mockImplementationOnce(() => {
      throw new Error('blocked');
    });
    expect(removeStored('local', 'blocked')).toBe(false);
  });
});
