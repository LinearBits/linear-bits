import { describe, expect, it, vi } from 'vitest';

const loadOfflineSnapshot = vi.hoisted(() => vi.fn());

vi.mock('./loadOfflineSnapshot', () => ({ loadOfflineSnapshot }));

import { isPublicOfflineLessonItem, loadOfflineLesson } from './offlineLessonSnapshot';

describe('loadOfflineLesson', () => {
  it('reads only a canonical Free item from the dynamically loaded snapshot', async () => {
    const lesson = { id: 'prep-arrays-two-sum', title: 'Two Sum', blocks: [] };
    loadOfflineSnapshot.mockResolvedValue({ lessons: { 'prep-arrays-two-sum': lesson } });

    expect(isPublicOfflineLessonItem('prep-arrays-two-sum')).toBe(true);
    expect(isPublicOfflineLessonItem('go-tiny-if-switch-scope')).toBe(false);
    await expect(loadOfflineLesson('prep-arrays-two-sum')).resolves.toEqual(lesson);
    await expect(loadOfflineLesson('go-tiny-if-switch-scope')).resolves.toBeNull();
    expect(loadOfflineSnapshot).toHaveBeenCalledOnce();
  });
});
