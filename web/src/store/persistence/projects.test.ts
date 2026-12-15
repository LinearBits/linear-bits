/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

describe('saved projects', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('loads only well-formed project snapshots', async () => {
    localStorage.setItem(
      STORAGE_KEYS.PROJECTS,
      JSON.stringify({
        good: { item: 'two-sum', mode: 'learn' },
        list: ['not', 'a', 'snapshot'],
        text: 'nope',
        nested: { item: { id: 1 } },
      }),
    );
    const { saveProject } = await import('./projects');

    saveProject('next', { item: 'n-queens' });

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.PROJECTS) ?? '{}')).toEqual({
      good: { item: 'two-sum', mode: 'learn' },
      next: { item: 'n-queens' },
    });
  });

  it('treats a non-object blob as no projects', async () => {
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify(['x']));
    const { saveProject } = await import('./projects');

    saveProject('first', { item: 'two-sum' });

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.PROJECTS) ?? '{}')).toEqual({
      first: { item: 'two-sum' },
    });
  });
});
