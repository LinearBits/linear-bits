/** @vitest-environment happy-dom */
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Catalog } from '@/content';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { useMemoryRoomWalk } from './useMemoryRoomWalk';

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  usePremiumFeature: () => ({ allowed: true, resolved: true }),
}));

// The Arrays course carries a preview-only card for every classic sort, and in
// the full catalog it comes before the Sorting course that owns the problem.
beforeEach(() => {
  vi.stubEnv('MODE', 'production');
  vi.stubEnv('DEV', false);
  const sorting = staticCatalog.courses.find((course) =>
    course.topics.some((topic) => topic.items.some((item) => item.id === 'insertion-sort')),
  )!;
  const courses = [{ ...sorting, id: 'arrays', topics: [] }, sorting];
  setLiveCatalog({ ...staticCatalog, courses } as Catalog, 'api');
});

afterEach(() => {
  vi.unstubAllEnvs();
  setLiveCatalog(staticCatalog, 'static');
});

it('keeps a problem on the walk when an earlier course previews its room', async () => {
  const { result } = renderHook(() => useMemoryRoomWalk());
  await waitFor(() => expect(result.current.settling).toBe(false));
  expect(result.current.door('insertion-sort')).toMatchObject({ itemId: 'insertion-sort' });
  expect(result.current.door('insertion-sort')?.localPreviewOnly).toBeUndefined();
});
